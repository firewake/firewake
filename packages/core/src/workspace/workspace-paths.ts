import { join, resolve } from "node:path";

export const WORKSPACE_DIRECTORY_NAME = "firewake";
export const WORKSPACE_CONFIG_FILE_NAME = "firewake.yaml";

export function workspaceConfigDirectory(rootDirectory: string): string {
	return join(resolve(rootDirectory), WORKSPACE_DIRECTORY_NAME);
}

export function workspaceConfigPath(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_CONFIG_FILE_NAME,
	);
}
