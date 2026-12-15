import {
	addPlugin,
	clearWorkspacePluginImageAsset,
	generateWorkspace,
	installPlugins,
	listPlugins,
	planGeneration,
	readModelsSnapshot,
	readWorkspacePluginImagePreviews,
	readWorkspaceSnapshot,
	removePlugin,
	saveWorkspacePluginImageAsset,
	updatePlugin,
	updateWorkspaceName,
	updateWorkspacePluginConfig,
} from "@firewake/core";
import { getRequest } from "@tanstack/react-start/server";
import { readWorkspaceGit } from "./workspace-git.server";

export interface StudioModelSummary {
	name: string;
	description?: string;
	attributeCount: number;
	relationCount: number;
	warningCount: number;
}

export function projectRoot(): string {
	const root = process.env.FIREWAKE_STUDIO_ROOT;
	if (!root) throw new Error("FIREWAKE_STUDIO_ROOT is not set.");
	return root;
}

export async function loadStudioWorkspace() {
	const root = projectRoot();
	const result = await readWorkspaceSnapshot(root);
	if (!result.success) {
		return { success: false as const, issues: result.issues };
	}

	const [pluginResult, modelsResult] = await Promise.all([
		listPlugins(root),
		readModelsSnapshot(root),
	]);

	const plugins = pluginResult.success ? pluginResult.plugins : [];
	const needsInstall = pluginResult.success ? pluginResult.needsInstall : false;
	const pluginIssues = pluginResult.success ? [] : pluginResult.issues;

	const warningCountsByFile = new Map<string, number>();
	if (modelsResult.success) {
		for (const warning of modelsResult.warnings) {
			if (!warning.filePath) continue;
			warningCountsByFile.set(
				warning.filePath,
				(warningCountsByFile.get(warning.filePath) ?? 0) + 1,
			);
		}
	}

	const models: StudioModelSummary[] = modelsResult.success
		? modelsResult.models.map((model) => ({
				name: model.name,
				...(model.config.description
					? { description: model.config.description }
					: {}),
				attributeCount: Object.keys(model.config.attributes).length,
				relationCount: Object.keys(model.config.relations ?? {}).length,
				warningCount: warningCountsByFile.get(model.filePath) ?? 0,
			}))
		: [];
	const hasModelIssues = !modelsResult.success;
	const hasModelWarnings =
		modelsResult.success && modelsResult.warnings.length > 0;

	return {
		success: true as const,
		config: result.workspace.config,
		revision: result.revision,
		plugins,
		needsInstall,
		pluginIssues,
		models,
		hasModelIssues,
		hasModelWarnings,
	};
}

export function loadStudioPluginImagePreviews() {
	return readWorkspacePluginImagePreviews(projectRoot());
}

export function loadStudioWorkspaceGit() {
	return readWorkspaceGit(projectRoot());
}

export function saveStudioWorkspaceName(data: {
	name: string;
	revision: string;
}) {
	return updateWorkspaceName({ ...data, rootDirectory: projectRoot() });
}

export function saveStudioWorkspacePluginConfig(data: {
	pluginId: string;
	values: Record<string, string | null>;
	revision: string;
}) {
	return updateWorkspacePluginConfig({
		...data,
		rootDirectory: projectRoot(),
	});
}

export async function uploadStudioWorkspacePluginImage(data: {
	pluginId: string;
	fieldKey: string;
	revision: string;
	file: File;
}) {
	const bytes = new Uint8Array(await data.file.arrayBuffer());
	return saveWorkspacePluginImageAsset({
		rootDirectory: projectRoot(),
		pluginId: data.pluginId,
		fieldKey: data.fieldKey,
		fileName: data.file.name,
		bytes,
		revision: data.revision,
	});
}

export function clearStudioWorkspacePluginImage(data: {
	pluginId: string;
	fieldKey: string;
	revision: string;
}) {
	return clearWorkspacePluginImageAsset({
		...data,
		rootDirectory: projectRoot(),
	});
}

export function addStudioPlugin(data: { spec: string }) {
	return addPlugin({
		rootDirectory: projectRoot(),
		spec: data.spec,
	});
}

export function removeStudioPlugin(data: { plugin: string }) {
	return removePlugin({
		rootDirectory: projectRoot(),
		plugin: data.plugin,
	});
}

export function updateStudioPlugin(data: { plugin?: string; to?: string }) {
	return updatePlugin({
		rootDirectory: projectRoot(),
		...(data.plugin !== undefined ? { plugin: data.plugin } : {}),
		...(data.to !== undefined ? { to: data.to } : {}),
	});
}

export function installStudioPlugins() {
	return installPlugins({ rootDirectory: projectRoot() });
}

export function loadStudioGenerationPlan() {
	return planGeneration({ rootDirectory: projectRoot() });
}

export function generateStudioWorkspace(data?: {
	selectedTemplates?: string[];
}) {
	return generateWorkspace({
		rootDirectory: projectRoot(),
		...(data?.selectedTemplates !== undefined
			? { selectedTemplates: data.selectedTemplates }
			: {}),
	});
}

export function assertStudioWriteOrigin(): void {
	const request = getRequest();
	if (request.headers.get("origin") !== new URL(request.url).origin) {
		throw new Response("Studio writes require a same-origin request.", {
			status: 403,
		});
	}
}
