import {
	findInstalledPluginById,
	scanInstalledPlugins,
} from "../plugins/scan-plugins";
import type { YamlIssue } from "../yaml/parse-yaml";
import {
	type UpdateYamlFileIssue,
	updateYamlFile,
	type YamlPatchOperation,
} from "../yaml/update-yaml-file";
import { buildPluginConfigPatch } from "./plugin-config";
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
	| { code: "WORKSPACE_CHANGED"; message: string }
	| { code: "WRITE_FAILED"; message: string }
	| {
			code: "PLUGIN_NOT_FOUND";
			message: string;
			path?: readonly (string | number)[];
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

export interface UpdateWorkspacePluginConfigOptions {
	rootDirectory: string;
	pluginId: string;
	values: Readonly<Record<string, string | null | undefined>>;
	revision: string;
}

export type UpdateWorkspacePluginConfigResult = UpdateWorkspaceResult;

function mapWorkspaceIssue(issue: UpdateYamlFileIssue): UpdateWorkspaceIssue {
	return issue.code === "FILE_CHANGED"
		? { code: "WORKSPACE_CHANGED", message: issue.message }
		: issue;
}

export async function updateWorkspace({
	rootDirectory,
	patch,
	revision,
}: UpdateWorkspaceOptions): Promise<UpdateWorkspaceResult> {
	const result = await updateYamlFile({
		filePath: workspaceConfigPath(rootDirectory),
		schema: workspaceSchema,
		patch,
		revision,
		changedMessage: "The workspace file changed. Reload it before saving.",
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

export async function updateWorkspacePluginConfig({
	rootDirectory,
	pluginId,
	values,
	revision,
}: UpdateWorkspacePluginConfigOptions): Promise<UpdateWorkspacePluginConfigResult> {
	const scan = await scanInstalledPlugins(rootDirectory);
	if (!scan.success) {
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_NOT_FOUND",
					message: scan.message,
					path: ["plugins", pluginId],
				},
			],
		};
	}

	const found = findInstalledPluginById(scan, pluginId);
	if (!found.success) {
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_NOT_FOUND",
					message: found.message,
					path: ["plugins", pluginId],
				},
			],
		};
	}

	const fields = found.entry.info.manifest.config?.fields;
	if (fields === undefined || fields.length === 0) {
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_NOT_FOUND",
					message: `Plugin "${pluginId}" does not declare configurable workspace fields.`,
					path: ["plugins", pluginId],
				},
			],
		};
	}

	const built = buildPluginConfigPatch(pluginId, fields, values);
	if (!built.success) {
		return { success: false, issues: built.issues };
	}

	return updateWorkspace({
		rootDirectory,
		patch: built.patch,
		revision,
	});
}
