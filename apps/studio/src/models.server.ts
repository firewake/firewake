import { relative, sep } from "node:path";
import {
	CORE_ATTRIBUTE_TYPES,
	coreAttributeSchema,
	createModel,
	deleteModel,
	readModelsSnapshot,
	removeModelAttribute,
	setModelDescription,
	upsertModelAttribute,
} from "@firewake/core";
import { projectRoot } from "./workspace.server";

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

	return {
		success: true as const,
		models: result.models,
		attributeTypes: [...CORE_ATTRIBUTE_TYPES],
	};
}

export interface StudioAttributeInput {
	type: "string" | "number" | "boolean" | "date" | "enum" | "json";
	required?: boolean | undefined;
	unique?: boolean | undefined;
	description?: string | undefined;
	default?: string | number | boolean | undefined;
	values?: string[] | undefined;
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

export function deleteStudioModel(data: { name: string; revision: string }) {
	return deleteModel({
		rootDirectory: projectRoot(),
		name: data.name,
		revision: data.revision,
	});
}
