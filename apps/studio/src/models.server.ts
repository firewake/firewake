import {
	createModel,
	deleteModel,
	type ModelPatchOperation,
	readModelsSnapshot,
	updateModel,
} from "@firewake/core";
import { projectRoot } from "./workspace.server";

export async function loadStudioModels() {
	const result = await readModelsSnapshot(projectRoot());
	if (!result.success) {
		return { success: false as const, issues: result.issues };
	}

	return {
		success: true as const,
		models: result.models,
	};
}

export function createStudioModel(data: {
	name: string;
	description?: string;
}) {
	return createModel({
		rootDirectory: projectRoot(),
		name: data.name,
		...(data.description !== undefined
			? { description: data.description }
			: {}),
	});
}

export function updateStudioModel(data: {
	name: string;
	revision: string;
	patch: readonly ModelPatchOperation[];
}) {
	return updateModel({
		rootDirectory: projectRoot(),
		name: data.name,
		revision: data.revision,
		patch: data.patch,
	});
}

export function deleteStudioModel(data: { name: string; revision: string }) {
	return deleteModel({
		rootDirectory: projectRoot(),
		name: data.name,
		revision: data.revision,
	});
}
