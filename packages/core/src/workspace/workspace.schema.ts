import { isValidNpmPackageName } from "@firewake/sdk";
import { z } from "zod";

import { workspaceNameSchema } from "./workspace-name";

export const workspaceTypeSchema = z.string().superRefine((value, context) => {
	if (value.length === 0) {
		context.addIssue({
			code: "custom",
			message: "Workspace type must not be empty.",
		});
		return;
	}

	if (value !== value.trim()) {
		context.addIssue({
			code: "custom",
			message: "Workspace type must not have leading or trailing whitespace.",
		});
		return;
	}

	if (!isValidNpmPackageName(value)) {
		context.addIssue({
			code: "custom",
			message:
				'Workspace type must be a valid npm package name (for example "@firewake/plugin-nextjs").',
		});
	}
});

const workspacePluginEntrySchema = z
	.record(z.string(), z.union([z.string(), z.record(z.string(), z.string())]))
	.superRefine((entry, ctx) => {
		for (const [key, value] of Object.entries(entry)) {
			if (key === "customIdentifierStart" || key === "customIdentifierEnd") {
				continue;
			}
			if (typeof value !== "string") {
				ctx.addIssue({
					code: "custom",
					path: [key],
					message: `Plugin config field "${key}" must be a string.`,
				});
			}
		}
	});

/**
 * Load/write schema for firewake.yaml.
 * Plugin config is intentionally lenient: unknown plugin ids and field keys are
 * preserved so clones, hand-edits, and removed plugins never unload a workspace.
 * Field-level validation happens only when writing via updateWorkspacePluginConfig.
 * `customIdentifierStart` / `customIdentifierEnd` accept a string or string map
 * here; pattern and pair rules are enforced during generation.
 */
export const workspaceSchema = z.strictObject({
	schemaVersion: z.literal(1),
	name: workspaceNameSchema,
	type: workspaceTypeSchema.optional(),
	plugins: z.record(z.string(), workspacePluginEntrySchema).optional(),
});

/**
 * Plugin config entries are strings for declared config fields, or string /
 * type-map values for `customIdentifierStart` and `customIdentifierEnd`.
 */
export type WorkspaceConfig = z.output<typeof workspaceSchema>;
export type WorkspacePluginsConfig = NonNullable<WorkspaceConfig["plugins"]>;
export type WorkspacePluginConfigValues = WorkspacePluginsConfig[string];
export type WorkspacePluginConfigValue = WorkspacePluginConfigValues[string];
