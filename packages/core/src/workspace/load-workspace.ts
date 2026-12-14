import { resolve } from "node:path";

import { readToolingDependencies } from "../plugins/project-tooling";
import { loadYamlFile } from "../yaml/load-yaml-file";
import type { YamlIssue } from "../yaml/parse-yaml";
import { yamlRevision } from "../yaml/update-yaml-file";

import type { WorkspaceConfig } from "./workspace.schema";
import { workspaceSchema } from "./workspace.schema";
import { workspaceConfigPath } from "./workspace-paths";

export type WorkspaceIssueCode = YamlIssue["code"] | "PLUGIN_NOT_DECLARED";

export interface WorkspaceIssue {
	code: WorkspaceIssueCode;
	message: string;
	path?: readonly (string | number)[];
}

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
			issues: WorkspaceIssue[];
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

	const workspaceType = result.data.type;
	if (workspaceType !== undefined) {
		const tooling = await readToolingDependencies(rootDirectory);
		if (!tooling.success) {
			return {
				success: false,
				configPath,
				issues: [
					{
						code: "PLUGIN_NOT_DECLARED",
						message: `Workspace type "${workspaceType}" could not be verified: ${tooling.message}`,
						path: ["type"],
					},
				],
			};
		}

		if (!Object.hasOwn(tooling.dependencies, workspaceType)) {
			return {
				success: false,
				configPath,
				issues: [
					{
						code: "PLUGIN_NOT_DECLARED",
						message: `Workspace type "${workspaceType}" is not declared in firewake/package.json.`,
						path: ["type"],
					},
				],
			};
		}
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
	return yamlRevision(source);
}
