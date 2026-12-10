import { realpath } from "node:fs/promises";
import type { YamlIssue } from "../yaml/parse-yaml";
import {
	type UpdateYamlFileIssue,
	updateYamlFile,
	type YamlPatchOperation,
} from "../yaml/update-yaml-file";
import type { LoadedModel } from "./load-models";
import {
	type AttributeSchemaExtension,
	composeModelSchema,
	type ModelConfig,
} from "./model.schema";
import { validateEntityName } from "./model-name";
import { MODEL_FILE_EXTENSION, modelFilePath } from "./model-paths";

export type ModelPatchOperation = YamlPatchOperation;

export interface UpdateModelOptions {
	rootDirectory: string;
	name: string;
	patch: readonly ModelPatchOperation[];
	revision: string;
	extensions?: readonly AttributeSchemaExtension[];
}

export type UpdateModelIssue =
	| YamlIssue
	| {
			code: "INVALID_NAME" | "MODEL_BUSY" | "MODEL_CHANGED" | "WRITE_FAILED";
			message: string;
			path?: readonly (string | number)[];
	  };

export type UpdateModelResult =
	| { success: true; model: LoadedModel }
	| { success: false; issues: UpdateModelIssue[] };

function mapModelIssue(issue: UpdateYamlFileIssue): UpdateModelIssue {
	if (issue.code === "FILE_BUSY") {
		return { code: "MODEL_BUSY", message: issue.message };
	}
	if (issue.code === "FILE_CHANGED") {
		return { code: "MODEL_CHANGED", message: issue.message };
	}
	return issue;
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

	let filePath: string;
	try {
		filePath = modelFilePath(await realpath(rootDirectory), name);
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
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
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error ? error.message : "Could not save model.",
				},
			],
		};
	}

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
		busyMessage: "Another Firewake process is saving. Try again.",
	});

	if (!result.success) {
		return {
			success: false,
			issues: result.issues.map(mapModelIssue),
		};
	}

	const config = result.data as ModelConfig;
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
