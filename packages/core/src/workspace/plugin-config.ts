import { extname } from "node:path";
import {
	DEFAULT_IMAGE_ACCEPT,
	isValidHexColor,
	type PluginConfigField,
} from "@firewake/sdk";

import type { YamlPatchOperation } from "../yaml/update-yaml-file";
import type { WorkspacePluginConfigValues } from "./workspace.schema";

export type ResolvedPluginConfigValues = Record<string, string | null>;

export type PluginConfigResolveWarning = {
	code: "INVALID_PLUGIN_CONFIG";
	message: string;
	path: readonly (string | number)[];
};

export function allowedImageExtensions(
	field: PluginConfigField,
): readonly string[] {
	return field.accept ?? DEFAULT_IMAGE_ACCEPT;
}

export function isAllowedImageExtension(
	field: PluginConfigField,
	extension: string,
): boolean {
	const normalized = extension.toLowerCase();
	return (
		normalized.length > 0 && allowedImageExtensions(field).includes(normalized)
	);
}

export function renderImageOutputPath(
	outputPattern: string,
	extension: string,
): string {
	return outputPattern.replaceAll("{{extension}}", extension.toLowerCase());
}

export function derivePublicAssetUrl(
	relativeOutputPath: string,
): string | null {
	const normalized = relativeOutputPath
		.replaceAll("\\", "/")
		.replace(/^\/+/, "");
	if (!normalized.startsWith("public/")) return null;
	const rest = normalized.slice("public/".length);
	return rest.length > 0 ? `/${rest}` : null;
}

function isSafeWorkspaceRelativePath(value: string): boolean {
	if (value.length === 0 || /[\0\r\n]/.test(value)) return false;
	const normalized = value.replaceAll("\\", "/");
	if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
		return false;
	}
	const segments = normalized.split("/");
	return !segments.some(
		(segment) => segment === "" || segment === "." || segment === "..",
	);
}

function normalizeColorValue(value: string): string {
	return value.toLowerCase();
}

/**
 * Resolve declared config fields against stored YAML values.
 * - Whitespace-only stored values are treated as unset; `default` fills gaps.
 * - Invalid hand-edited `color` values fall back to `default` (or `null`) and
 *   emit a warning — templates must never receive unvalidated CSS tokens.
 * - `image` fields resolve to the derived public URL (e.g. `/brand/logo.svg`)
 *   when `output` is under `public/`, using either the configured source path
 *   or the plugin's `defaultAsset`.
 */
export function resolvePluginConfigValues(
	fields: readonly PluginConfigField[],
	configured: Readonly<WorkspacePluginConfigValues> | undefined,
): {
	values: ResolvedPluginConfigValues;
	warnings: PluginConfigResolveWarning[];
} {
	const result: ResolvedPluginConfigValues = {};
	const warnings: PluginConfigResolveWarning[] = [];

	for (const field of fields) {
		const raw =
			configured !== undefined && Object.hasOwn(configured, field.key)
				? configured[field.key]
				: undefined;
		const trimmed = typeof raw === "string" ? raw.trim() : "";

		if (field.type === "image") {
			const sourcePath =
				trimmed.length > 0 ? trimmed : (field.defaultAsset ?? null);
			if (sourcePath !== null && field.output !== undefined) {
				const ext = extname(sourcePath).toLowerCase();
				if (ext.length > 0) {
					const renderedOutput = renderImageOutputPath(field.output, ext);
					result[field.key] = derivePublicAssetUrl(renderedOutput);
					continue;
				}
			}
			result[field.key] = null;
			continue;
		}

		if (field.type === "color") {
			if (trimmed.length > 0) {
				if (isValidHexColor(trimmed)) {
					result[field.key] = normalizeColorValue(trimmed);
				} else {
					const fallback =
						field.default !== undefined
							? normalizeColorValue(field.default)
							: null;
					result[field.key] = fallback;
					warnings.push({
						code: "INVALID_PLUGIN_CONFIG",
						message: `${field.label} value "${trimmed}" is not a valid hex color; using ${fallback ?? "null"} instead.`,
						path: [field.key],
					});
				}
				continue;
			}
			result[field.key] =
				field.default !== undefined ? normalizeColorValue(field.default) : null;
			continue;
		}

		if (trimmed.length > 0) {
			result[field.key] = trimmed;
		} else if (field.default !== undefined) {
			result[field.key] = field.default;
		} else {
			result[field.key] = null;
		}
	}

	return { values: result, warnings };
}

export type PluginConfigPatchIssue = {
	code: "INVALID_SCHEMA";
	message: string;
	path: readonly (string | number)[];
};

/**
 * Build YAML patch ops for a plugin config write.
 * Empty/whitespace values delete the key (required without default is rejected).
 */
export function buildPluginConfigPatch(
	pluginId: string,
	fields: readonly PluginConfigField[],
	values: Readonly<Record<string, string | null | undefined>>,
):
	| { success: true; patch: YamlPatchOperation[] }
	| { success: false; issues: PluginConfigPatchIssue[] } {
	const fieldsByKey = new Map(
		fields.map((field) => [field.key, field] as const),
	);
	const issues: PluginConfigPatchIssue[] = [];
	const patch: YamlPatchOperation[] = [];

	for (const [fieldKey, rawValue] of Object.entries(values)) {
		const field = fieldsByKey.get(fieldKey);
		if (field === undefined) {
			issues.push({
				code: "INVALID_SCHEMA",
				message: `Unknown config field "${fieldKey}" for plugin "${pluginId}".`,
				path: ["plugins", pluginId, fieldKey],
			});
			continue;
		}

		const trimmed =
			typeof rawValue === "string"
				? rawValue.trim()
				: rawValue === null || rawValue === undefined
					? ""
					: String(rawValue).trim();

		if (trimmed.length === 0) {
			const hasFallback =
				field.type === "image"
					? field.defaultAsset !== undefined
					: field.default !== undefined;

			if (field.required === true && !hasFallback) {
				issues.push({
					code: "INVALID_SCHEMA",
					message: `${field.label} must not be empty.`,
					path: ["plugins", pluginId, fieldKey],
				});
				continue;
			}

			patch.push({
				path: ["plugins", pluginId, fieldKey],
				delete: true,
				pruneEmptyParent: true,
			});
			continue;
		}

		if (field.type === "color") {
			if (!isValidHexColor(trimmed)) {
				issues.push({
					code: "INVALID_SCHEMA",
					message: `${field.label} must be a valid hex color (e.g. #e25822).`,
					path: ["plugins", pluginId, fieldKey],
				});
				continue;
			}
			patch.push({
				path: ["plugins", pluginId, fieldKey],
				value: trimmed.toLowerCase(),
			});
			continue;
		}

		if (field.type === "image") {
			const normalized = trimmed.replaceAll("\\", "/");
			if (!isSafeWorkspaceRelativePath(normalized)) {
				issues.push({
					code: "INVALID_SCHEMA",
					message: `${field.label} must be a relative path inside the workspace.`,
					path: ["plugins", pluginId, fieldKey],
				});
				continue;
			}
			const ext = extname(normalized).toLowerCase();
			if (!isAllowedImageExtension(field, ext)) {
				issues.push({
					code: "INVALID_SCHEMA",
					message: `${field.label} file extension "${ext || "(none)"}" is not supported (allowed: ${allowedImageExtensions(field).join(", ")}).`,
					path: ["plugins", pluginId, fieldKey],
				});
				continue;
			}
			patch.push({
				path: ["plugins", pluginId, fieldKey],
				value: normalized,
			});
			continue;
		}

		patch.push({
			path: ["plugins", pluginId, fieldKey],
			value: trimmed,
		});
	}

	if (issues.length > 0) {
		return { success: false, issues };
	}

	return { success: true, patch };
}
