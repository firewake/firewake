import { join } from "node:path";

import { workspaceConfigDirectory } from "../workspace/workspace-paths";

export const WORKSPACE_MODELS_DIR_NAME = "models";
export const MODEL_FILE_EXTENSION = ".yaml";

export function workspaceModelsDirectory(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_MODELS_DIR_NAME,
	);
}

export function modelFilePath(rootDirectory: string, name: string): string {
	return join(
		workspaceModelsDirectory(rootDirectory),
		`${name}${MODEL_FILE_EXTENSION}`,
	);
}
