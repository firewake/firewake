import { join, resolve } from "node:path";

export const WORKSPACE_DIRECTORY_NAME = "firewake";
export const WORKSPACE_ASSETS_DIR_NAME = "assets";
export const WORKSPACE_CONFIG_FILE_NAME = "firewake.yaml";
export const WORKSPACE_PACKAGE_JSON_FILE_NAME = "package.json";
export const WORKSPACE_PACKAGE_LOCK_FILE_NAME = "package-lock.json";
export const WORKSPACE_GITIGNORE_FILE_NAME = ".gitignore";
export const WORKSPACE_NODE_MODULES_DIR_NAME = "node_modules";

export function workspaceConfigDirectory(rootDirectory: string): string {
	return join(resolve(rootDirectory), WORKSPACE_DIRECTORY_NAME);
}

export function workspaceConfigPath(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_CONFIG_FILE_NAME,
	);
}

export function workspacePackageJsonPath(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_PACKAGE_JSON_FILE_NAME,
	);
}

export function workspacePackageLockPath(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_PACKAGE_LOCK_FILE_NAME,
	);
}

export function workspaceGitignorePath(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_GITIGNORE_FILE_NAME,
	);
}

export function workspaceNodeModulesDirectory(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_NODE_MODULES_DIR_NAME,
	);
}

export function workspaceAssetsDirectory(rootDirectory: string): string {
	return join(
		workspaceConfigDirectory(rootDirectory),
		WORKSPACE_ASSETS_DIR_NAME,
	);
}

export function workspacePluginAssetsDirectory(
	rootDirectory: string,
	pluginId: string,
): string {
	return join(workspaceAssetsDirectory(rootDirectory), pluginId);
}
