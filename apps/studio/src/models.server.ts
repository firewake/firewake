import { relative, sep } from "node:path";
import {
	CORE_ATTRIBUTE_TYPES,
	CORE_RELATION_TYPES,
	coreAttributeSchema,
	coreRelationSchema,
	createModel,
	deleteModel,
	RELATION_ON_DELETE_ACTIONS,
	readModelsSnapshot,
	removeModelAttribute,
	removeModelRelation,
	setModelDescription,
	upsertModelAttribute,
	upsertModelRelation,
} from "@firewake/core";
import type {
	StudioAttributeInput,
	StudioRelationInput,
} from "./models.functions";
import { projectRoot } from "./workspace.server";

export interface StudioModelWarning {
	code: string;
	message: string;
	modelName?: string;
	relationName?: string;
}

function formatRelativeIssue(
	root: string,
	issue: { code: string; message: string; filePath?: string },
) {
	if (!issue.filePath) return { code: issue.code, message: issue.message };
	const rel = relative(root, issue.filePath).split(sep).join("/");
	return {
		code: issue.code,
		message: rel ? `${rel}: ${issue.message}` : issue.message,
	};
}

export async function loadStudioModels() {
	const root = projectRoot();
	const result = await readModelsSnapshot(root);
	if (!result.success) {
		return {
			success: false as const,
			issues: result.issues.map((issue) => formatRelativeIssue(root, issue)),
		};
	}

	const modelByFile = new Map(
		result.models.map((model) => [model.filePath, model.name]),
	);

	const warnings: StudioModelWarning[] = result.warnings.map((warning) => {
		const modelName = warning.filePath
			? modelByFile.get(warning.filePath)
			: undefined;
		const relationName =
			warning.path?.[0] === "relations" && typeof warning.path[1] === "string"
				? warning.path[1]
				: undefined;
		return {
			code: warning.code,
			message: warning.message,
			...(modelName !== undefined ? { modelName } : {}),
			...(relationName !== undefined ? { relationName } : {}),
		};
	});

	return {
		success: true as const,
		models: result.models,
		warnings,
		attributeTypes: [...CORE_ATTRIBUTE_TYPES],
		relationTypes: [...CORE_RELATION_TYPES],
		onDeleteActions: [...RELATION_ON_DELETE_ACTIONS],
	};
}

export function createStudioModel(data: {
	name: string;
	description?: string | undefined;
}) {
	return createModel({
		rootDirectory: projectRoot(),
		name: data.name,
		...(data.description !== undefined
			? { description: data.description }
			: {}),
	});
}

export function saveStudioModelDescription(data: {
	name: string;
	description?: string | undefined;
	revision: string;
}) {
	return setModelDescription({
		rootDirectory: projectRoot(),
		name: data.name,
		revision: data.revision,
		...(data.description !== undefined
			? { description: data.description }
			: {}),
	});
}

export function saveStudioModelAttribute(data: {
	name: string;
	attributeName: string;
	attribute: StudioAttributeInput;
	revision: string;
}) {
	const parsed = coreAttributeSchema.safeParse(data.attribute);
	if (!parsed.success) {
		return Promise.resolve({
			success: false as const,
			issues: parsed.error.issues.map((issue) => ({
				code: "INVALID_SCHEMA" as const,
				message: issue.message,
			})),
		});
	}

	return upsertModelAttribute({
		rootDirectory: projectRoot(),
		name: data.name,
		attributeName: data.attributeName,
		attribute: parsed.data,
		revision: data.revision,
	});
}

export function removeStudioModelAttribute(data: {
	name: string;
	attributeName: string;
	revision: string;
}) {
	return removeModelAttribute({
		rootDirectory: projectRoot(),
		name: data.name,
		attributeName: data.attributeName,
		revision: data.revision,
	});
}

export function saveStudioModelRelation(data: {
	name: string;
	relationName: string;
	relation: StudioRelationInput;
	revision: string;
}) {
	const parsed = coreRelationSchema.safeParse(data.relation);
	if (!parsed.success) {
		return Promise.resolve({
			success: false as const,
			issues: parsed.error.issues.map((issue) => ({
				code: "INVALID_SCHEMA" as const,
				message: issue.message,
			})),
		});
	}

	return upsertModelRelation({
		rootDirectory: projectRoot(),
		name: data.name,
		relationName: data.relationName,
		relation: parsed.data,
		revision: data.revision,
	});
}

export function removeStudioModelRelation(data: {
	name: string;
	relationName: string;
	revision: string;
}) {
	return removeModelRelation({
		rootDirectory: projectRoot(),
		name: data.name,
		relationName: data.relationName,
		revision: data.revision,
	});
}

export function deleteStudioModel(data: { name: string; revision: string }) {
	return deleteModel({
		rootDirectory: projectRoot(),
		name: data.name,
		revision: data.revision,
	});
}
