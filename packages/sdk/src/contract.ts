import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import validateNpmPackageName from "validate-npm-package-name";
import { z } from "zod";

import { TEMPLATE_SCOPES, type TemplateScope } from "./template-context";

export const PLUGIN_VERSION = 1 as const;

export const PLUGIN_KINDS = ["project-type", "integration"] as const;
export type PluginKind = (typeof PLUGIN_KINDS)[number];

export const SUPPORTED_PACKAGE_MANAGERS = [
	"npm",
	"pnpm",
	"yarn",
	"bun",
] as const;
export type PackageManager = (typeof SUPPORTED_PACKAGE_MANAGERS)[number];

export const PLUGIN_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export const COMMAND_CONTEXT_KEYS = [
	"projectName",
	"project-name",
	"projectDir",
	"project-dir",
	"packageManager",
	"package-manager",
] as const;

export interface CommandRenderContext {
	projectName: string;
	projectDir: string;
	packageManager: PackageManager;
}

export const pluginIdSchema = z
	.string()
	.regex(
		PLUGIN_ID_PATTERN,
		"Plugin id must be lowercase kebab-case starting with a letter (e.g. 'nextjs').",
	);

export const pluginKindSchema = z.enum(PLUGIN_KINDS);

export const commandArgvSchema = z
	.array(z.string().min(1, "Command arguments must not be empty."))
	.min(1, "Command argv must contain at least an executable.");

export const commandListSchema = z
	.array(commandArgvSchema)
	.min(1, "Command list must contain at least one command.");

export const newCommandsSchema = z.object({
	default: commandListSchema,
	npm: commandListSchema.optional(),
	pnpm: commandListSchema.optional(),
	yarn: commandListSchema.optional(),
	bun: commandListSchema.optional(),
});

export const pluginCommandsSchema = z.object({
	new: newCommandsSchema.optional(),
});

export type PluginNewCommands = z.infer<typeof newCommandsSchema>;
export type PluginCommands = z.infer<typeof pluginCommandsSchema>;

export const templateScopeSchema = z.enum(TEMPLATE_SCOPES);

export const pluginTemplateEntrySchema = z.looseObject({
	id: pluginIdSchema,
	source: z.string().trim().min(1, "Template source must not be empty."),
	scope: templateScopeSchema,
	output: z.string().trim().min(1, "Template output path must not be empty."),
	description: z
		.string()
		.trim()
		.min(1, "description must not be empty.")
		.optional(),
});

export const pluginTemplatesSchema = z
	.array(pluginTemplateEntrySchema)
	.superRefine((entries, ctx) => {
		const seen = new Set<string>();
		for (const [index, entry] of entries.entries()) {
			if (seen.has(entry.id)) {
				ctx.addIssue({
					code: "custom",
					path: [index, "id"],
					message: `Duplicate template id "${entry.id}".`,
				});
			}
			seen.add(entry.id);
		}
	});

export interface PluginTemplateEntry {
	id: string;
	source: string;
	scope: TemplateScope;
	output: string;
	description?: string;
}

export const firewakePluginBlockSchema = z.looseObject({
	pluginVersion: z.literal(PLUGIN_VERSION),
	id: pluginIdSchema,
	kind: pluginKindSchema,
	displayName: z.string().trim().min(1, "displayName must not be empty."),
	description: z
		.string()
		.trim()
		.min(1, "description must not be empty.")
		.optional(),
	commands: pluginCommandsSchema.optional(),
	templates: pluginTemplatesSchema.optional(),
});

export function isValidNpmPackageName(name: string): boolean {
	if (name.length === 0 || name !== name.trim()) return false;
	const result = validateNpmPackageName(name);
	return result.validForNewPackages || result.validForOldPackages;
}

export const pluginPackageJsonSchema = z
	.object({
		name: z
			.string()
			.refine(
				isValidNpmPackageName,
				"Plugin package.json must specify a valid npm package name.",
			),
		version: z
			.string()
			.trim()
			.min(1, "Plugin package.json must specify a non-empty version string."),
		firewake: firewakePluginBlockSchema,
	})
	.superRefine((data, ctx) => {
		if (
			data.firewake.kind === "project-type" &&
			data.firewake.commands?.new?.default === undefined
		) {
			ctx.addIssue({
				code: "custom",
				path: ["firewake", "commands", "new", "default"],
				message:
					'Project-type plugins must declare "firewake.commands.new.default".',
			});
		}
	});

export interface PluginManifest {
	pluginVersion: typeof PLUGIN_VERSION;
	id: string;
	kind: PluginKind;
	displayName: string;
	description?: string;
	commands?: PluginCommands;
	templates?: PluginTemplateEntry[];
}

export interface PluginPackageInfo {
	packageName: string;
	version: string;
	manifest: PluginManifest;
}

export type PluginContractIssueCode = "PLUGIN_INVALID" | "PLUGIN_INCOMPATIBLE";

export interface PluginContractIssue {
	code: PluginContractIssueCode;
	message: string;
	path?: readonly (string | number)[];
}

export type ParsePluginPackageResult =
	| { success: true; plugin: PluginPackageInfo }
	| { success: false; issues: PluginContractIssue[] };

const incompatibleVersionSchema = z.object({
	firewake: z.object({
		pluginVersion: z.number().int().gt(PLUGIN_VERSION),
	}),
});

export function parsePluginPackageJson(raw: unknown): ParsePluginPackageResult {
	const futureVersion = incompatibleVersionSchema.safeParse(raw);
	if (futureVersion.success) {
		const requested = futureVersion.data.firewake.pluginVersion;
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_INCOMPATIBLE",
					message: `Plugin requires pluginVersion ${requested}, but this version of Firewake supports up to ${PLUGIN_VERSION}. Update Firewake to use this plugin.`,
					path: ["firewake", "pluginVersion"],
				},
			],
		};
	}

	const parsed = pluginPackageJsonSchema.safeParse(raw);
	if (!parsed.success) {
		return {
			success: false,
			issues: parsed.error.issues.map((issue) => {
				const path = issue.path.filter(
					(segment): segment is string | number =>
						typeof segment === "string" || typeof segment === "number",
				);
				return {
					code: "PLUGIN_INVALID" as const,
					message:
						path.length > 0
							? `${path.join(".")}: ${issue.message}`
							: issue.message,
					...(path.length > 0 ? { path } : {}),
				};
			}),
		};
	}

	const { name, version, firewake } = parsed.data;
	return {
		success: true,
		plugin: {
			packageName: name,
			version,
			manifest: {
				pluginVersion: firewake.pluginVersion,
				id: firewake.id,
				kind: firewake.kind,
				displayName: firewake.displayName,
				...(firewake.description !== undefined
					? { description: firewake.description }
					: {}),
				...(firewake.commands !== undefined
					? { commands: firewake.commands }
					: {}),
				...(firewake.templates !== undefined
					? {
							templates: firewake.templates.map((entry) => ({
								id: entry.id,
								source: entry.source,
								scope: entry.scope,
								output: entry.output,
								...(entry.description !== undefined
									? { description: entry.description }
									: {}),
							})),
						}
					: {}),
			},
		},
	};
}

export async function readPluginPackage(
	pluginDirectory: string,
): Promise<ParsePluginPackageResult> {
	const packageJsonPath = join(resolve(pluginDirectory), "package.json");
	let source: string;

	try {
		source = await readFile(packageJsonPath, "utf8");
	} catch (error) {
		const missing =
			error !== null &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "ENOENT";

		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_INVALID",
					message: missing
						? `Plugin package.json not found at ${packageJsonPath}.`
						: `Failed to read plugin package.json at ${packageJsonPath}.`,
				},
			],
		};
	}

	let raw: unknown;
	try {
		raw = JSON.parse(source);
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_INVALID",
					message:
						error instanceof Error
							? `Invalid JSON in plugin package.json: ${error.message}`
							: "Invalid JSON in plugin package.json.",
				},
			],
		};
	}

	return parsePluginPackageJson(raw);
}
