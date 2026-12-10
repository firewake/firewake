import { realpath } from "node:fs/promises";
import type { YamlIssue } from "../yaml/parse-yaml";
import {
	type UpdateYamlFileIssue,
	updateYamlFile,
	type YamlPatchOperation,
} from "../yaml/update-yaml-file";
import { type WorkspaceConfig, workspaceSchema } from "./workspace.schema";
import { workspaceConfigPath } from "./workspace-paths";

export type WorkspacePatchOperation = YamlPatchOperation;

export interface UpdateWorkspaceOptions {
	rootDirectory: string;
	patch: readonly WorkspacePatchOperation[];
	revision: string;
}

export type UpdateWorkspaceIssue =
	| YamlIssue
	| {
			code: "WORKSPACE_BUSY" | "WORKSPACE_CHANGED" | "WRITE_FAILED";
			message: string;
	  };

export type UpdateWorkspaceResult =
	| { success: true; config: WorkspaceConfig; revision: string }
	| { success: false; issues: UpdateWorkspaceIssue[] };

export interface UpdateWorkspaceNameOptions {
	rootDirectory: string;
	name: string;
	revision: string;
}

export type UpdateWorkspaceNameResult =
	| { success: true; name: string; revision: string }
	| { success: false; issues: UpdateWorkspaceIssue[] };

function mapWorkspaceIssue(issue: UpdateYamlFileIssue): UpdateWorkspaceIssue {
	if (issue.code === "FILE_BUSY") {
		return { code: "WORKSPACE_BUSY", message: issue.message };
	}
	if (issue.code === "FILE_CHANGED") {
		return { code: "WORKSPACE_CHANGED", message: issue.message };
	}
	return issue;
}

export async function updateWorkspace({
	rootDirectory,
	patch,
	revision,
}: UpdateWorkspaceOptions): Promise<UpdateWorkspaceResult> {
	let configPath: string;
	try {
		configPath = workspaceConfigPath(await realpath(rootDirectory));
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			return {
				success: false,
				issues: [
					{
						code: "WORKSPACE_CHANGED",
						message: "The workspace file changed. Reload it before saving.",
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
						error instanceof Error
							? error.message
							: "Could not save workspace.",
				},
			],
		};
	}

	const result = await updateYamlFile({
		filePath: configPath,
		schema: workspaceSchema,
		patch,
		revision,
		changedMessage: "The workspace file changed. Reload it before saving.",
		busyMessage: "Another Firewake process is saving. Try again.",
	});

	if (!result.success) {
		return {
			success: false,
			issues: result.issues.map(mapWorkspaceIssue),
		};
	}

	return {
		success: true,
		config: result.data,
		revision: result.revision,
	};
}

export async function updateWorkspaceName({
	rootDirectory,
	name,
	revision,
}: UpdateWorkspaceNameOptions): Promise<UpdateWorkspaceNameResult> {
	const result = await updateWorkspace({
		rootDirectory,
		patch: [{ path: ["name"], value: name }],
		revision,
	});

	if (!result.success) return result;
	return {
		success: true,
		name: result.config.name,
		revision: result.revision,
	};
}
