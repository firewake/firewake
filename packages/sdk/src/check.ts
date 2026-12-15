import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
	type CommandRenderContext,
	type PackageManager,
	type PluginPackageInfo,
	readPluginPackage,
	SUPPORTED_PACKAGE_MANAGERS,
} from "./contract";
import { renderPluginCommands } from "./render";
import {
	readPluginTemplateSource,
	resolvePluginAssetSource,
	validateTemplateSyntax,
} from "./template-render";

export type PluginCheckIssueCode =
	| "DIRECTORY_NOT_FOUND"
	| "PLUGIN_INVALID"
	| "PLUGIN_INCOMPATIBLE"
	| "TEMPLATE_RENDER_ERROR"
	| "TEMPLATE_NOT_FOUND"
	| "TEMPLATE_SYNTAX_ERROR"
	| "INVALID_TEMPLATE_SOURCE";

export interface PluginCheckIssue {
	code: PluginCheckIssueCode;
	message: string;
	file?: string;
}

export interface CheckPluginResult {
	success: boolean;
	directory: string;
	plugin?: PluginPackageInfo;
	checkedVariants: string[];
	checkedTemplates: string[];
	issues: PluginCheckIssue[];
}

function sampleContextFor(
	packageManager: PackageManager,
): CommandRenderContext {
	return {
		projectName: "sample-app",
		projectDir: join("/tmp", "sample-app"),
		packageManager,
	};
}

export async function checkPlugin(
	pluginDirectory: string,
): Promise<CheckPluginResult> {
	const directory = resolve(pluginDirectory);
	const issues: PluginCheckIssue[] = [];
	const checkedVariants: string[] = [];
	const checkedTemplates: string[] = [];

	try {
		const stats = await stat(directory);
		if (!stats.isDirectory()) {
			return {
				success: false,
				directory,
				checkedVariants,
				checkedTemplates,
				issues: [
					{
						code: "DIRECTORY_NOT_FOUND",
						message: `Plugin path is not a directory: ${directory}`,
					},
				],
			};
		}
	} catch {
		return {
			success: false,
			directory,
			checkedVariants,
			checkedTemplates,
			issues: [
				{
					code: "DIRECTORY_NOT_FOUND",
					message: `Plugin directory not found: ${directory}`,
				},
			],
		};
	}

	const pkgResult = await readPluginPackage(directory);
	if (!pkgResult.success) {
		return {
			success: false,
			directory,
			checkedVariants,
			checkedTemplates,
			issues: pkgResult.issues.map((issue) => ({
				code: issue.code,
				message: issue.message,
				file: "package.json",
			})),
		};
	}

	const { plugin } = pkgResult;
	const newCommands = plugin.manifest.commands?.new;

	if (newCommands !== undefined) {
		const variants: Array<{
			name: string;
			pm: PackageManager;
			specs: readonly (readonly string[])[];
		}> = [{ name: "new.default", pm: "npm", specs: newCommands.default }];

		for (const pm of SUPPORTED_PACKAGE_MANAGERS) {
			const specs = newCommands[pm];
			if (specs !== undefined) {
				variants.push({ name: `new.${pm}`, pm, specs });
			}
		}

		for (const variant of variants) {
			checkedVariants.push(variant.name);
			const rendered = renderPluginCommands(
				variant.specs,
				sampleContextFor(variant.pm),
			);
			if (!rendered.success) {
				for (const issue of rendered.issues) {
					issues.push({
						code: issue.code,
						message: `firewake.commands.${variant.name}: ${issue.message}`,
						file: "package.json",
					});
				}
			}
		}
	}

	for (const template of plugin.manifest.templates ?? []) {
		checkedTemplates.push(template.id);

		const outputSyntax = validateTemplateSyntax(template.output);
		if (!outputSyntax.success) {
			for (const issue of outputSyntax.issues) {
				issues.push({
					code: issue.code,
					message: `firewake.templates.${template.id}.output: ${issue.message}`,
					file: "package.json",
				});
			}
		}

		const sourceResult = await readPluginTemplateSource(
			directory,
			template.source,
		);
		if (!sourceResult.success) {
			for (const issue of sourceResult.issues) {
				issues.push({
					code: issue.code,
					message: `firewake.templates.${template.id}: ${issue.message}`,
					file: template.source,
				});
			}
			continue;
		}

		const contentSyntax = validateTemplateSyntax(sourceResult.content);
		if (!contentSyntax.success) {
			for (const issue of contentSyntax.issues) {
				issues.push({
					code: issue.code,
					message: `firewake.templates.${template.id}: ${issue.message}`,
					file: template.source,
				});
			}
		}
	}

	for (const field of plugin.manifest.config?.fields ?? []) {
		if (field.type !== "image" || field.defaultAsset === undefined) continue;
		const assetResult = await resolvePluginAssetSource(
			directory,
			field.defaultAsset,
		);
		if (!assetResult.success) {
			for (const issue of assetResult.issues) {
				issues.push({
					code: issue.code,
					message: `firewake.config.fields.${field.key}.defaultAsset: ${issue.message}`,
					file: field.defaultAsset,
				});
			}
		}
	}

	return {
		success: issues.length === 0,
		directory,
		plugin,
		checkedVariants,
		checkedTemplates,
		issues,
	};
}
