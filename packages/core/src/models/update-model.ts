import type { YamlIssue } from "../yaml/parse-yaml";
import {
	type UpdateYamlFileIssue,
	updateYamlFile,
	type YamlPatchOperation,
} from "../yaml/update-yaml-file";
import { type LoadedModel, readModelsSnapshot } from "./load-models";
import {
	type AttributeSchemaExtension,
	composeModelSchema,
	coreRelationSchema,
	type ModelAttribute,
	type ModelRelation,
} from "./model.schema";
import { attributeNameSchema, validateEntityName } from "./model-name";
import { MODEL_FILE_EXTENSION, modelFilePath } from "./model-paths";
import { validateModelRelations } from "./validate-relations";

export type ModelPatchOperation = YamlPatchOperation;

export interface UpdateModelOptions {
	rootDirectory: string;
	name: string;
	patch: readonly ModelPatchOperation[];
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export interface SetModelDescriptionOptions {
	rootDirectory: string;
	name: string;
	description?: string;
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export interface UpsertModelAttributeOptions {
	rootDirectory: string;
	name: string;
	attributeName: string;
	attribute: ModelAttribute;
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export interface RemoveModelAttributeOptions {
	rootDirectory: string;
	name: string;
	attributeName: string;
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export interface UpsertModelRelationOptions {
	rootDirectory: string;
	name: string;
	relationName: string;
	relation: ModelRelation;
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export interface RemoveModelRelationOptions {
	rootDirectory: string;
	name: string;
	relationName: string;
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export type UpdateModelIssue =
	| YamlIssue
	| {
			code:
				| "INVALID_NAME"
				| "MODEL_CHANGED"
				| "WRITE_FAILED"
				| "INVALID_RELATION_INVERSE";
			message: string;
			path?: readonly (string | number)[];
	  };

export type UpdateModelResult =
	| { success: true; model: LoadedModel }
	| { success: false; issues: UpdateModelIssue[] };

function mapModelIssue(issue: UpdateYamlFileIssue): UpdateModelIssue {
	return issue.code === "FILE_CHANGED"
		? { code: "MODEL_CHANGED", message: issue.message }
		: issue;
}

export async function updateModel({
	rootDirectory,
	name,
	patch,
	revision,
	extensions,
}: UpdateModelOptions): Promise<UpdateModelResult> {
	const nameCheck = validateEntityName(name);
	if (!nameCheck.success) {
		return {
			success: false,
			issues: nameCheck.issues.map((issue) => ({
				code: "INVALID_NAME",
				path: ["name"],
				message: issue.message,
			})),
		};
	}

	const filePath = modelFilePath(rootDirectory, name);
	const schema = composeModelSchema(extensions).superRefine((data, context) => {
		if (data.name !== name) {
			context.addIssue({
				code: "custom",
				path: ["name"],
				message: `Model name "${data.name}" must match filename "${name}${MODEL_FILE_EXTENSION}".`,
			});
		}
	});

	const result = await updateYamlFile({
		filePath,
		schema,
		patch,
		revision,
		changedMessage: `Model "${name}" changed. Reload it before saving.`,
	});

	if (!result.success) {
		return {
			success: false,
			issues: result.issues.map(mapModelIssue),
		};
	}

	const config = result.data;
	return {
		success: true,
		model: {
			name: config.name,
			filePath,
			config,
			revision: result.revision,
		},
	};
}

export function setModelDescription({
	rootDirectory,
	name,
	description,
	revision,
	extensions,
}: SetModelDescriptionOptions): Promise<UpdateModelResult> {
	const trimmed = description?.trim() ?? "";
	const patch: ModelPatchOperation[] =
		trimmed.length > 0
			? [{ path: ["description"], value: trimmed }]
			: [{ path: ["description"], delete: true }];

	return updateModel({
		rootDirectory,
		name,
		patch,
		revision,
		...(extensions !== undefined ? { extensions } : {}),
	});
}

export async function upsertModelAttribute({
	rootDirectory,
	name,
	attributeName,
	attribute,
	revision,
	extensions,
}: UpsertModelAttributeOptions): Promise<UpdateModelResult> {
	const attrKey = attributeName.trim();
	const keyCheck = attributeNameSchema.safeParse(attrKey);
	if (!keyCheck.success) {
		return {
			success: false,
			issues: keyCheck.error.issues.map(({ message }) => ({
				code: "INVALID_SCHEMA",
				path: ["attributes", attrKey],
				message,
			})),
		};
	}

	// Patch field-by-field so inline YAML comments and plugin-contributed keys stay intact.
	const base = ["attributes", attrKey] as const;
	const patch: ModelPatchOperation[] = [
		{ path: [...base, "type"], value: attribute.type },
		attribute.type === "enum"
			? { path: [...base, "values"], value: attribute.values }
			: { path: [...base, "values"], delete: true },
		attribute.required === true
			? { path: [...base, "required"], value: true }
			: { path: [...base, "required"], delete: true },
		attribute.unique === true
			? { path: [...base, "unique"], value: true }
			: { path: [...base, "unique"], delete: true },
		attribute.description !== undefined &&
		attribute.description.trim().length > 0
			? {
					path: [...base, "description"],
					value: attribute.description.trim(),
				}
			: { path: [...base, "description"], delete: true },
		attribute.type !== "json" && attribute.default !== undefined
			? { path: [...base, "default"], value: attribute.default }
			: { path: [...base, "default"], delete: true },
	];

	return updateModel({
		rootDirectory,
		name,
		patch,
		revision,
		...(extensions !== undefined ? { extensions } : {}),
	});
}

export function removeModelAttribute({
	rootDirectory,
	name,
	attributeName,
	revision,
	extensions,
}: RemoveModelAttributeOptions): Promise<UpdateModelResult> {
	return updateModel({
		rootDirectory,
		name,
		patch: [{ path: ["attributes", attributeName], delete: true }],
		revision,
		...(extensions !== undefined ? { extensions } : {}),
	});
}

export async function upsertModelRelation({
	rootDirectory,
	name,
	relationName,
	relation,
	revision,
	extensions,
}: UpsertModelRelationOptions): Promise<UpdateModelResult> {
	const nameCheck = validateEntityName(name);
	if (!nameCheck.success) {
		return {
			success: false,
			issues: nameCheck.issues.map((issue) => ({
				code: "INVALID_NAME",
				path: ["name"],
				message: issue.message,
			})),
		};
	}

	const relKey = relationName.trim();
	const keyCheck = attributeNameSchema.safeParse(relKey);
	if (!keyCheck.success) {
		return {
			success: false,
			issues: keyCheck.error.issues.map(({ message }) => ({
				code: "INVALID_SCHEMA",
				path: ["relations", relKey],
				message,
			})),
		};
	}

	const parsedRelation = coreRelationSchema.safeParse(relation);
	if (!parsedRelation.success) {
		return {
			success: false,
			issues: parsedRelation.error.issues.map(({ message, path }) => ({
				code: "INVALID_SCHEMA",
				path: ["relations", relKey, ...path.map(String)],
				message,
			})),
		};
	}

	// Validate cross-model inverse compatibility after confirming revision matches.
	const snapshot = await readModelsSnapshot(
		rootDirectory,
		extensions !== undefined ? { extensions } : undefined,
	);
	if (snapshot.success) {
		const current = snapshot.models.find((model) => model.name === name);
		if (!current || current.revision !== revision) {
			return {
				success: false,
				issues: [
					{
						code: "MODEL_CHANGED",
						message: `Model "${name}" changed. Reload it before saving.`,
					},
				],
			};
		}

		const candidateModels = snapshot.models.map((model) =>
			model.name !== name
				? model
				: {
						...model,
						config: {
							...model.config,
							relations: {
								...(model.config.relations ?? {}),
								[relKey]: parsedRelation.data,
							},
						},
					},
		);
		const graph = validateModelRelations(candidateModels);
		if (graph.errors.length > 0) {
			return {
				success: false,
				issues: graph.errors.map(({ message, path }) => ({
					code: "INVALID_RELATION_INVERSE",
					message,
					...(path !== undefined ? { path } : {}),
				})),
			};
		}
	}

	const validRelation = parsedRelation.data;
	const isFkOwner =
		validRelation.type === "one-to-one" || validRelation.type === "many-to-one";
	const base = ["relations", relKey] as const;
	const patch: ModelPatchOperation[] = [
		{ path: [...base, "type"], value: validRelation.type },
		{ path: [...base, "target"], value: validRelation.target },
		isFkOwner && validRelation.required === true
			? { path: [...base, "required"], value: true }
			: { path: [...base, "required"], delete: true },
		isFkOwner && validRelation.onDelete !== undefined
			? { path: [...base, "onDelete"], value: validRelation.onDelete }
			: { path: [...base, "onDelete"], delete: true },
		validRelation.type === "many-to-many" && validRelation.through !== undefined
			? { path: [...base, "through"], value: validRelation.through }
			: { path: [...base, "through"], delete: true },
		validRelation.inverse !== undefined
			? { path: [...base, "inverse"], value: validRelation.inverse }
			: { path: [...base, "inverse"], delete: true },
		validRelation.description !== undefined
			? { path: [...base, "description"], value: validRelation.description }
			: { path: [...base, "description"], delete: true },
	];

	return updateModel({
		rootDirectory,
		name,
		patch,
		revision,
		...(extensions !== undefined ? { extensions } : {}),
	});
}

export function removeModelRelation({
	rootDirectory,
	name,
	relationName,
	revision,
	extensions,
}: RemoveModelRelationOptions): Promise<UpdateModelResult> {
	return updateModel({
		rootDirectory,
		name,
		patch: [
			{
				path: ["relations", relationName],
				delete: true,
				pruneEmptyParent: true,
			},
		],
		revision,
		...(extensions !== undefined ? { extensions } : {}),
	});
}
