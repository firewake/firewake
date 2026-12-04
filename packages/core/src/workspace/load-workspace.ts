import { createHash } from "node:crypto";
import { resolve } from "node:path";

import { loadYamlFile } from "../yaml/load-yaml-file";
import type { YamlIssue } from "../yaml/parse-yaml";

import { type WorkspaceConfig, workspaceSchema } from "./workspace.schema";
import { workspaceConfigPath } from "./workspace-paths";

export interface LoadedWorkspace {
	rootDirectory: string;
	configPath: string;
	config: WorkspaceConfig;
}

export type LoadWorkspaceResult =
	| { success: true; workspace: LoadedWorkspace }
	| {
			success: false;
			configPath: string;
			issues: YamlIssue[];
	  };

export type WorkspaceSnapshotResult =
	| { success: true; workspace: LoadedWorkspace; revision: string }
	| Extract<LoadWorkspaceResult, { success: false }>;

export async function loadWorkspace(
	directory: string,
): Promise<LoadWorkspaceResult> {
	const result = await readWorkspaceSnapshot(directory);
	return result.success
		? { success: true, workspace: result.workspace }
		: result;
}

export async function readWorkspaceSnapshot(
	directory: string,
): Promise<WorkspaceSnapshotResult> {
	const rootDirectory = resolve(directory);

	const configPath = workspaceConfigPath(rootDirectory);

	const result = await loadYamlFile(configPath, workspaceSchema);

	if (!result.success) {
		return {
			success: false,
			configPath,
			issues: result.issues,
		};
	}

	return {
		success: true,
		revision: workspaceRevision(result.source),
		workspace: {
			rootDirectory,
			configPath,
			config: result.data,
		},
	};
}

export function workspaceRevision(source: string): string {
	return createHash("sha256").update(source).digest("hex");
}
