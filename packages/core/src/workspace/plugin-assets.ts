import {
	mkdir,
	readFile,
	realpath,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import {
	type PluginConfigField,
	resolvePluginAssetSource,
} from "@firewake/sdk";
import isPathInside from "is-path-inside";

import { MAX_PLUGIN_IMAGE_BYTES } from "../plugin-limits";
import {
	findInstalledPluginById,
	scanInstalledPlugins,
} from "../plugins/scan-plugins";
import { readWorkspaceSnapshot } from "./load-workspace";
import {
	allowedImageExtensions,
	isAllowedImageExtension,
} from "./plugin-config";
import {
	type UpdateWorkspaceIssue,
	updateWorkspacePluginConfig,
} from "./update-workspace";
import type { WorkspaceConfig } from "./workspace.schema";
import {
	WORKSPACE_ASSETS_DIR_NAME,
	WORKSPACE_DIRECTORY_NAME,
	workspacePluginAssetsDirectory,
} from "./workspace-paths";

export function imageMimeTypeForExtension(extension: string): string {
	switch (extension.toLowerCase()) {
		case ".svg":
			return "image/svg+xml";
		case ".png":
			return "image/png";
		case ".webp":
			return "image/webp";
		case ".jpg":
		case ".jpeg":
			return "image/jpeg";
		case ".ico":
			return "image/x-icon";
		case ".gif":
			return "image/gif";
		default:
			return "application/octet-stream";
	}
}

export function bytesToImageDataUrl(bytes: Buffer, extension: string): string {
	const mime = imageMimeTypeForExtension(extension);
	return `data:${mime};base64,${bytes.toString("base64")}`;
}

export interface SaveWorkspacePluginImageAssetOptions {
	rootDirectory: string;
	pluginId: string;
	fieldKey: string;
	fileName: string;
	bytes: Uint8Array;
	revision: string;
}

export type SaveWorkspacePluginImageAssetResult =
	| {
			success: true;
			assetPath: string;
			config: WorkspaceConfig;
			revision: string;
	  }
	| { success: false; issues: UpdateWorkspaceIssue[] };

export interface ClearWorkspacePluginImageAssetOptions {
	rootDirectory: string;
	pluginId: string;
	fieldKey: string;
	revision: string;
}

export type ClearWorkspacePluginImageAssetResult =
	| {
			success: true;
			config: WorkspaceConfig;
			revision: string;
	  }
	| { success: false; issues: UpdateWorkspaceIssue[] };

export interface PluginImagePreview {
	source: "custom" | "default" | "missing" | "none";
	relativePath?: string;
	dataUrl?: string;
}

async function resolveImageField(
	rootDirectory: string,
	pluginId: string,
	fieldKey: string,
): Promise<
	| { success: true; field: PluginConfigField }
	| { success: false; issues: UpdateWorkspaceIssue[] }
> {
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

	const field = found.entry.info.manifest.config?.fields.find(
		(entry) => entry.key === fieldKey,
	);
	if (field === undefined || field.type !== "image") {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_SCHEMA",
					message: `Field "${fieldKey}" is not an image config field on plugin "${pluginId}".`,
					path: ["plugins", pluginId, fieldKey],
				},
			],
		};
	}

	return { success: true, field };
}

async function removeManagedAssetIfInside(
	rootDirectory: string,
	pluginId: string,
	fieldKey: string,
	relativePath: string | undefined,
	keepAbsolutePath?: string,
): Promise<void> {
	if (relativePath === undefined || relativePath.trim().length === 0) return;
	const root = resolve(rootDirectory);
	const managedDir = workspacePluginAssetsDirectory(root, pluginId);
	const candidate = resolve(root, relativePath);
	if (!isPathInside(candidate, managedDir)) return;
	if (keepAbsolutePath !== undefined && candidate === keepAbsolutePath) return;
	const fileName = basename(candidate);
	if (fileName !== fieldKey && !fileName.startsWith(`${fieldKey}.`)) return;
	await rm(candidate, { force: true }).catch(() => undefined);
}

/**
 * Store an uploaded image under `firewake/assets/<pluginId>/<fieldKey><ext>`
 * and record its workspace-relative path in `firewake/firewake.yaml`.
 */
export async function saveWorkspacePluginImageAsset({
	rootDirectory,
	pluginId,
	fieldKey,
	fileName,
	bytes,
	revision,
}: SaveWorkspacePluginImageAssetOptions): Promise<SaveWorkspacePluginImageAssetResult> {
	const root = resolve(rootDirectory);
	const fieldResult = await resolveImageField(root, pluginId, fieldKey);
	if (!fieldResult.success) return fieldResult;
	const { field } = fieldResult;

	const extension = extname(fileName).toLowerCase();
	if (!isAllowedImageExtension(field, extension)) {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_SCHEMA",
					message: `${field.label} file extension "${extension || "(none)"}" is not supported (allowed: ${allowedImageExtensions(field).join(", ")}).`,
					path: ["plugins", pluginId, fieldKey],
				},
			],
		};
	}

	if (bytes.byteLength === 0) {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_SCHEMA",
					message: `${field.label} file must not be empty.`,
					path: ["plugins", pluginId, fieldKey],
				},
			],
		};
	}

	if (bytes.byteLength > MAX_PLUGIN_IMAGE_BYTES) {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_SCHEMA",
					message: `${field.label} exceeds the maximum size of ${MAX_PLUGIN_IMAGE_BYTES / (1024 * 1024)} MB.`,
					path: ["plugins", pluginId, fieldKey],
				},
			],
		};
	}

	const snapshot = await readWorkspaceSnapshot(root);
	if (!snapshot.success) {
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						snapshot.issues[0]?.message ?? "Could not read workspace config.",
				},
			],
		};
	}
	if (snapshot.revision !== revision) {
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

	const rawPreviousPath =
		snapshot.workspace.config.plugins?.[pluginId]?.[fieldKey];
	const previousPath =
		typeof rawPreviousPath === "string" ? rawPreviousPath : undefined;
	const managedDir = workspacePluginAssetsDirectory(root, pluginId);
	const targetFileName = `${fieldKey}${extension}`;
	const targetAbsolutePath = join(managedDir, targetFileName);
	const targetRelativePath = `${WORKSPACE_DIRECTORY_NAME}/${WORKSPACE_ASSETS_DIR_NAME}/${pluginId}/${targetFileName}`;

	let previousBytes: Buffer | null = null;
	try {
		previousBytes = await readFile(targetAbsolutePath);
	} catch {
		previousBytes = null;
	}

	try {
		await mkdir(managedDir, { recursive: true });
		await writeFile(targetAbsolutePath, bytes);
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error
							? `Failed to save asset "${targetRelativePath}": ${error.message}`
							: `Failed to save asset "${targetRelativePath}".`,
				},
			],
		};
	}

	const updated = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId,
		values: { [fieldKey]: targetRelativePath },
		revision,
	});

	if (!updated.success) {
		try {
			if (previousBytes !== null) {
				await writeFile(targetAbsolutePath, previousBytes);
			} else {
				await rm(targetAbsolutePath, { force: true });
			}
		} catch {
			// Best-effort restore; surface the original config failure.
		}
		return updated;
	}

	await removeManagedAssetIfInside(
		root,
		pluginId,
		fieldKey,
		previousPath,
		targetAbsolutePath,
	);

	return {
		success: true,
		assetPath: targetRelativePath,
		config: updated.config,
		revision: updated.revision,
	};
}

/**
 * Remove the configured image path from `firewake/firewake.yaml` and delete
 * the managed SoT file under `firewake/assets/<pluginId>/` if present.
 */
export async function clearWorkspacePluginImageAsset({
	rootDirectory,
	pluginId,
	fieldKey,
	revision,
}: ClearWorkspacePluginImageAssetOptions): Promise<ClearWorkspacePluginImageAssetResult> {
	const root = resolve(rootDirectory);
	const fieldResult = await resolveImageField(root, pluginId, fieldKey);
	if (!fieldResult.success) return fieldResult;

	const snapshot = await readWorkspaceSnapshot(root);
	const rawPreviousPath = snapshot.success
		? snapshot.workspace.config.plugins?.[pluginId]?.[fieldKey]
		: undefined;
	const previousPath =
		typeof rawPreviousPath === "string" ? rawPreviousPath : undefined;

	const updated = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId,
		values: { [fieldKey]: null },
		revision,
	});
	if (!updated.success) return updated;

	await removeManagedAssetIfInside(root, pluginId, fieldKey, previousPath);

	return {
		success: true,
		config: updated.config,
		revision: updated.revision,
	};
}

/**
 * Build data-URL previews for all declared `image` config fields across
 * installed plugins (covering custom workspace files and plugin defaults).
 */
export async function readWorkspacePluginImagePreviews(
	rootDirectory: string,
): Promise<Record<string, Record<string, PluginImagePreview>>> {
	const root = resolve(rootDirectory);
	const previews: Record<string, Record<string, PluginImagePreview>> = {};

	const [snapshot, scan] = await Promise.all([
		readWorkspaceSnapshot(root),
		scanInstalledPlugins(root),
	]);
	if (!snapshot.success || !scan.success) return previews;

	let realRoot: string;
	try {
		realRoot = await realpath(root);
	} catch {
		return previews;
	}

	for (const entry of scan.installed) {
		const pluginId = entry.info.manifest.id;
		const fields = entry.info.manifest.config?.fields ?? [];
		const imageFields = fields.filter((field) => field.type === "image");
		if (imageFields.length === 0) continue;

		const pluginPreviews: Record<string, PluginImagePreview> = {};

		for (const field of imageFields) {
			const raw = snapshot.workspace.config.plugins?.[pluginId]?.[field.key];
			const configuredPath = typeof raw === "string" ? raw.trim() : "";

			if (configuredPath.length > 0) {
				const candidate = resolve(root, configuredPath);
				if (!isPathInside(candidate, root)) {
					pluginPreviews[field.key] = {
						source: "missing",
						relativePath: configuredPath,
					};
					continue;
				}
				try {
					const realCandidate = await realpath(candidate);
					if (!isPathInside(realCandidate, realRoot)) {
						pluginPreviews[field.key] = {
							source: "missing",
							relativePath: configuredPath,
						};
						continue;
					}
					const info = await stat(realCandidate);
					if (!info.isFile() || info.size > MAX_PLUGIN_IMAGE_BYTES) {
						pluginPreviews[field.key] = {
							source: "missing",
							relativePath: configuredPath,
						};
						continue;
					}
					const bytes = await readFile(realCandidate);
					pluginPreviews[field.key] = {
						source: "custom",
						relativePath: configuredPath,
						dataUrl: bytesToImageDataUrl(bytes, extname(realCandidate)),
					};
				} catch {
					pluginPreviews[field.key] = {
						source: "missing",
						relativePath: configuredPath,
					};
				}
				continue;
			}

			if (field.defaultAsset !== undefined) {
				const resolvedDefault = await resolvePluginAssetSource(
					entry.pluginDir,
					field.defaultAsset,
				);
				if (resolvedDefault.success) {
					try {
						const bytes = await readFile(resolvedDefault.filePath);
						pluginPreviews[field.key] = {
							source: "default",
							relativePath: field.defaultAsset,
							dataUrl: bytesToImageDataUrl(
								bytes,
								extname(resolvedDefault.filePath),
							),
						};
						continue;
					} catch {
						// Fall through to missing
					}
				}
				pluginPreviews[field.key] = {
					source: "missing",
					relativePath: field.defaultAsset,
				};
				continue;
			}

			pluginPreviews[field.key] = { source: "none" };
		}

		previews[pluginId] = pluginPreviews;
	}

	return previews;
}
