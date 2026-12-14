import type { PluginConfigField } from "@firewake/sdk";

import type { YamlPatchOperation } from "../yaml/update-yaml-file";

export type ResolvedPluginConfigValues = Record<string, string | null>;

/**
 * Resolve declared config fields against stored YAML values.
 * Whitespace-only stored values are treated as unset; `default` fills gaps.
 */
export function resolvePluginConfigValues(
	fields: readonly PluginConfigField[],
	configured: Readonly<Record<string, string>> | undefined,
): ResolvedPluginConfigValues {
	const result: ResolvedPluginConfigValues = {};

	for (const field of fields) {
		const raw =
			configured !== undefined && Object.hasOwn(configured, field.key)
				? configured[field.key]
				: undefined;
		const trimmed = typeof raw === "string" ? raw.trim() : "";

		if (trimmed.length > 0) {
			result[field.key] = trimmed;
		} else if (field.default !== undefined) {
			result[field.key] = field.default;
		} else {
			result[field.key] = null;
		}
	}

	return result;
}

export function isPluginConfigComplete(
	fields: readonly PluginConfigField[],
	resolved: ResolvedPluginConfigValues,
): boolean {
	return fields.every((field) => {
		if (field.required !== true) return true;
		const value = resolved[field.key] ?? null;
		return value !== null && value.trim().length > 0;
	});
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
			if (field.required === true && field.default === undefined) {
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
