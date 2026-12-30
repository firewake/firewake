import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import {
	type CustomIdentifierConfig,
	compileTemplate,
	customIdentifierConfigSchema,
	type EntityTemplateContext,
	type PluginConfigField,
	type PluginKind,
	type PluginPackageInfo,
	type PluginTemplateEntry,
	type ResolvedCustomIdentifiers,
	readPluginTemplateSource,
	resolveCustomIdentifiers,
	resolvePluginAssetSource,
	type TemplateRenderContext,
	type TemplateScope,
	validateCustomIdentifierPair,
	type WorkspaceTemplateContext,
} from "@firewake/sdk";
import isPathInside from "is-path-inside";

import { loadModels, type ModelIssueCode } from "../models/load-models";
import { MAX_PLUGIN_IMAGE_BYTES } from "../plugin-limits";
import { scanInstalledPlugins } from "../plugins/scan-plugins";
import {
	loadWorkspace,
	type WorkspaceIssue,
} from "../workspace/load-workspace";
import { bytesToImageDataUrl } from "../workspace/plugin-assets";
import {
	allowedImageExtensions,
	isAllowedImageExtension,
	renderImageOutputPath,
} from "../workspace/plugin-config";
import type { WorkspacePluginConfigValues } from "../workspace/workspace.schema";
import { workspaceConfigDirectory } from "../workspace/workspace-paths";
import { isFsError } from "../yaml/fs-error";
import { buildWorkspaceTemplateContext } from "./context";
import {
	mergeProtectedRegions,
	type PlannedProtectedRegion,
} from "./protected-regions";
import { inspectExistingTemplateTarget } from "./target-file";

export type GenerationIssueCode =
	| WorkspaceIssue["code"]
	| ModelIssueCode
	| "PLUGIN_NOT_INSTALLED"
	| "PLUGIN_INVALID"
	| "PLUGIN_INCOMPATIBLE"
	| "TEMPLATE_NOT_FOUND"
	| "TEMPLATE_SYNTAX_ERROR"
	| "TEMPLATE_RENDER_ERROR"
	| "INVALID_TEMPLATE_SOURCE"
	| "INVALID_CUSTOM_IDENTIFIER"
	| "PROTECTED_REGION_DUPLICATE"
	| "PROTECTED_REGION_NESTED"
	| "PROTECTED_REGION_MALFORMED"
	| "PROTECTED_REGION_REMOVED"
	| "PROTECTED_REGION_READ_FAILED"
	| "TARGET_FILE_CHANGED"
	| "ASSET_NOT_FOUND"
	| "INVALID_ASSET_SOURCE"
	| "INVALID_OUTPUT_PATH"
	| "GENERATION_PATH_CONFLICT"
	| "WRITE_FAILED";

export interface GenerationIssue {
	code: GenerationIssueCode;
	message: string;
	filePath?: string;
	pluginId?: string;
	templateId?: string;
}

export type GenerationWarningCode = ModelIssueCode | "INVALID_PLUGIN_CONFIG";

export interface GenerationWarning {
	code: GenerationWarningCode;
	message: string;
	filePath?: string;
	path?: readonly (string | number)[];
	pluginId?: string;
}

export interface PlannedTemplateSummary {
	key: string;
	kind?: "template" | "asset";
	pluginId: string;
	pluginDisplayName: string;
	pluginPackage: string;
	pluginKind: PluginKind;
	templateId: string;
	templateType?: string;
	scope: TemplateScope;
	source: string;
	output: string;
	description?: string;
	customIdentifiers?: ResolvedCustomIdentifiers;
	selected: boolean;
	fileCount: number;
}

export interface PlannedGeneratedFile {
	kind: "template" | "asset";
	templateKey: string;
	pluginId: string;
	pluginDisplayName: string;
	pluginPackage: string;
	templateId: string;
	templateType?: string;
	templateSource: string;
	outputPattern: string;
	scope: TemplateScope;
	entityName?: string;
	relativePath: string;
	absolutePath: string;
	sourcePath: string;
	existedBefore: boolean;
	/** SHA-256 of existing target file bytes during planning, or null when absent. */
	baseRevision?: string | null;
	content: string;
	customIdentifiers?: ResolvedCustomIdentifiers;
	protectedRegions?: PlannedProtectedRegion[];
	previewDataUrl?: string;
	byteLength?: number;
	cleanupPaths?: string[];
}

export interface PlanGenerationOptions {
	rootDirectory: string;
	selectedTemplates?: readonly string[];
}

export type PlanGenerationResult =
	| {
			success: true;
			templates: PlannedTemplateSummary[];
			files: PlannedGeneratedFile[];
			pluginCount: number;
			templateCount: number;
			modelCount: number;
			warnings: GenerationWarning[];
	  }
	| {
			success: false;
			issues: GenerationIssue[];
	  };

interface LoadedPlugin {
	pluginDir: string;
	info: PluginPackageInfo;
}

function readWorkspaceCustomIdentifier(
	pluginId: string,
	pluginValues: Readonly<WorkspacePluginConfigValues> | undefined,
	key: "customIdentifierStart" | "customIdentifierEnd",
):
	| { success: true; config: CustomIdentifierConfig | undefined }
	| { success: false; message: string } {
	if (pluginValues === undefined || !Object.hasOwn(pluginValues, key)) {
		return { success: true, config: undefined };
	}

	const parsed = customIdentifierConfigSchema.safeParse(pluginValues[key]);
	if (!parsed.success) {
		return {
			success: false,
			message: `Plugin "${pluginId}" ${key}: ${parsed.error.issues[0]?.message ?? "invalid custom identifier config"}`,
		};
	}

	return { success: true, config: parsed.data };
}

async function targetExists(filePath: string): Promise<boolean> {
	try {
		await lstat(filePath);
		return true;
	} catch (error) {
		if (isFsError(error, "ENOENT")) return false;
		throw error;
	}
}

function validateOutputTarget(
	rootDir: string,
	firewakeDir: string,
	renderedOutput: string,
):
	| { success: true; absolutePath: string; relativePath: string }
	| { success: false; message: string } {
	const trimmed = renderedOutput.trim();
	if (trimmed.length === 0 || /[\0\r\n]/.test(trimmed)) {
		return {
			success: false,
			message: `Rendered output path "${renderedOutput}" is empty or contains invalid characters.`,
		};
	}

	const absolutePath = resolve(rootDir, trimmed);
	if (!isPathInside(absolutePath, rootDir)) {
		return {
			success: false,
			message: `Output path "${trimmed}" must resolve inside the workspace directory.`,
		};
	}

	if (
		relative(firewakeDir, absolutePath) === "" ||
		isPathInside(absolutePath, firewakeDir)
	) {
		return {
			success: false,
			message: `Output path "${trimmed}" cannot write inside the reserved "firewake/" directory.`,
		};
	}

	return {
		success: true,
		absolutePath,
		relativePath: relative(rootDir, absolutePath).replaceAll("\\", "/"),
	};
}

async function loadDeclaredPlugins(
	rootDir: string,
	activeType?: string,
): Promise<
	| { success: true; plugins: LoadedPlugin[] }
	| { success: false; issues: GenerationIssue[] }
> {
	const scan = await scanInstalledPlugins(rootDir, {
		...(activeType !== undefined ? { activeTypeFirst: activeType } : {}),
	});
	if (!scan.success) {
		return {
			success: false,
			issues: [{ code: "PLUGIN_INVALID", message: scan.message }],
		};
	}

	const issues: GenerationIssue[] = [];
	const plugins: LoadedPlugin[] = [];

	for (const entry of scan.entries) {
		if (entry.status === "missing") {
			issues.push({
				code: "PLUGIN_NOT_INSTALLED",
				message: `Plugin "${entry.packageName}" is declared in firewake/package.json but not installed.`,
			});
			continue;
		}

		if (entry.status === "invalid") {
			issues.push({
				code: "PLUGIN_INVALID",
				message: `${entry.packageName}: ${entry.message}`,
			});
			continue;
		}

		plugins.push({ pluginDir: entry.pluginDir, info: entry.info });
	}

	for (const [pluginId, packages] of scan.duplicateIds) {
		issues.push({
			code: "PLUGIN_INVALID",
			message: `Plugin id "${pluginId}" is declared by multiple packages: ${packages.join(", ")}.`,
		});
	}

	return issues.length > 0
		? { success: false, issues }
		: { success: true, plugins };
}

async function planTemplateFiles(params: {
	plugin: LoadedPlugin;
	template: PluginTemplateEntry;
	templateKey: string;
	customIdentifiers: ResolvedCustomIdentifiers;
	workspaceContext: WorkspaceTemplateContext;
	rootDir: string;
	realRootDir: string;
	firewakeDir: string;
	realFirewakeDir: string;
	seenTargets: Map<string, PlannedGeneratedFile>;
	files: PlannedGeneratedFile[];
	issues: GenerationIssue[];
}): Promise<void> {
	const {
		plugin,
		template,
		templateKey,
		customIdentifiers,
		workspaceContext,
		rootDir,
		realRootDir,
		firewakeDir,
		realFirewakeDir,
		seenTargets,
		files,
		issues,
	} = params;
	const { id: pluginId, displayName: pluginDisplayName } = plugin.info.manifest;

	const sourceResult = await readPluginTemplateSource(
		plugin.pluginDir,
		template.source,
	);
	if (!sourceResult.success) {
		for (const issue of sourceResult.issues) {
			issues.push({
				code: issue.code,
				message: `Plugin "${pluginId}" template "${template.id}": ${issue.message}`,
				pluginId,
				templateId: template.id,
			});
		}
		return;
	}

	const compiledOutput = compileTemplate(template.output);
	if (!compiledOutput.success) {
		for (const issue of compiledOutput.issues) {
			issues.push({
				code: issue.code,
				message: `Plugin "${pluginId}" template "${template.id}" output path: ${issue.message}`,
				pluginId,
				templateId: template.id,
			});
		}
		return;
	}

	const compiledContent = compileTemplate(sourceResult.content);
	if (!compiledContent.success) {
		for (const issue of compiledContent.issues) {
			issues.push({
				code: issue.code,
				message: `Plugin "${pluginId}" template "${template.id}": ${issue.message}`,
				pluginId,
				templateId: template.id,
			});
		}
		return;
	}

	const invocations: Array<{
		context: TemplateRenderContext;
		entityName?: string;
	}> =
		template.scope === "workspace"
			? [{ context: workspaceContext }]
			: workspaceContext.entities.map((entity) => {
					const entityContext: EntityTemplateContext = {
						...workspaceContext,
						entity,
					};
					return { context: entityContext, entityName: entity.name };
				});

	for (const invocation of invocations) {
		const renderedPath = compiledOutput.render(invocation.context);
		if (!renderedPath.success) {
			for (const issue of renderedPath.issues) {
				issues.push({
					code: issue.code,
					message: `Plugin "${pluginId}" template "${template.id}" output path: ${issue.message}`,
					pluginId,
					templateId: template.id,
				});
			}
			continue;
		}

		const targetCheck = validateOutputTarget(
			rootDir,
			firewakeDir,
			renderedPath.output,
		);
		if (!targetCheck.success) {
			issues.push({
				code: "INVALID_OUTPUT_PATH",
				message: `Plugin "${pluginId}" template "${template.id}": ${targetCheck.message}`,
				pluginId,
				templateId: template.id,
			});
			continue;
		}

		const renderedContent = compiledContent.render(invocation.context, {
			customIdentifiers: {
				start: customIdentifiers.start,
				end: customIdentifiers.end,
			},
		});
		if (!renderedContent.success) {
			for (const issue of renderedContent.issues) {
				issues.push({
					code: issue.code,
					message: `Plugin "${pluginId}" template "${template.id}": ${issue.message}`,
					pluginId,
					templateId: template.id,
				});
			}
			continue;
		}

		const conflictKey = targetCheck.relativePath.toLowerCase();
		const existing = seenTargets.get(conflictKey);
		if (existing !== undefined) {
			issues.push({
				code: "GENERATION_PATH_CONFLICT",
				message: `Output path "${targetCheck.relativePath}" is targeted by both "${existing.pluginId}/${existing.templateId}" and "${pluginId}/${template.id}".`,
				filePath: targetCheck.absolutePath,
				pluginId,
				templateId: template.id,
			});
			continue;
		}

		const existingTarget = await inspectExistingTemplateTarget({
			absolutePath: targetCheck.absolutePath,
			relativePath: targetCheck.relativePath,
			realRootDir,
			realFirewakeDir,
		});
		if (!existingTarget.success) {
			issues.push({
				code: existingTarget.code,
				message: `Plugin "${pluginId}" template "${template.id}": ${existingTarget.message}`,
				filePath: targetCheck.absolutePath,
				pluginId,
				templateId: template.id,
			});
			continue;
		}

		const merged = mergeProtectedRegions({
			renderedContent: renderedContent.output,
			existingContent: existingTarget.existingContent,
			patterns: customIdentifiers,
			relativePath: targetCheck.relativePath,
		});
		if (!merged.success) {
			for (const issue of merged.issues) {
				issues.push({
					code: issue.code,
					message: `Plugin "${pluginId}" template "${template.id}": ${issue.message}`,
					filePath: targetCheck.absolutePath,
					pluginId,
					templateId: template.id,
				});
			}
			continue;
		}

		const planned: PlannedGeneratedFile = {
			kind: "template",
			templateKey,
			pluginId,
			pluginDisplayName,
			pluginPackage: plugin.info.packageName,
			templateId: template.id,
			...(template.type !== undefined ? { templateType: template.type } : {}),
			templateSource: template.source,
			outputPattern: template.output,
			scope: template.scope,
			...(invocation.entityName !== undefined
				? { entityName: invocation.entityName }
				: {}),
			relativePath: targetCheck.relativePath,
			absolutePath: targetCheck.absolutePath,
			sourcePath: sourceResult.filePath,
			existedBefore: existingTarget.existedBefore,
			baseRevision: existingTarget.baseRevision,
			content: merged.content,
			customIdentifiers,
			protectedRegions: merged.regions,
		};

		seenTargets.set(conflictKey, planned);
		files.push(planned);
	}
}

async function resolveWorkspaceAssetSource(
	rootDir: string,
	realRootDir: string,
	configuredPath: string,
): Promise<
	| { success: true; filePath: string }
	| {
			success: false;
			code: "ASSET_NOT_FOUND" | "INVALID_ASSET_SOURCE";
			message: string;
	  }
> {
	const candidate = resolve(rootDir, configuredPath);
	if (!isPathInside(candidate, rootDir)) {
		return {
			success: false,
			code: "INVALID_ASSET_SOURCE",
			message: `Configured asset "${configuredPath}" must resolve inside the workspace directory.`,
		};
	}

	let realCandidate: string;
	try {
		realCandidate = await realpath(candidate);
	} catch (error) {
		return {
			success: false,
			code: "ASSET_NOT_FOUND",
			message: isFsError(error, "ENOENT")
				? `Configured asset "${configuredPath}" was not found.`
				: `Could not resolve configured asset "${configuredPath}".`,
		};
	}

	if (!isPathInside(realCandidate, realRootDir)) {
		return {
			success: false,
			code: "INVALID_ASSET_SOURCE",
			message: `Configured asset "${configuredPath}" resolves outside the workspace directory.`,
		};
	}

	try {
		const info = await stat(realCandidate);
		if (!info.isFile()) {
			return {
				success: false,
				code: "ASSET_NOT_FOUND",
				message: `Configured asset "${configuredPath}" is a directory, not a file.`,
			};
		}
	} catch (error) {
		return {
			success: false,
			code: "ASSET_NOT_FOUND",
			message:
				error instanceof Error
					? `Could not inspect configured asset "${configuredPath}": ${error.message}`
					: `Could not inspect configured asset "${configuredPath}".`,
		};
	}

	return { success: true, filePath: realCandidate };
}

async function planPluginImageField(params: {
	plugin: LoadedPlugin;
	field: PluginConfigField;
	configuredValue: string | undefined;
	selectedSet: ReadonlySet<string> | undefined;
	rootDir: string;
	realRootDir: string;
	firewakeDir: string;
	templates: PlannedTemplateSummary[];
	seenTargets: Map<string, PlannedGeneratedFile>;
	files: PlannedGeneratedFile[];
	issues: GenerationIssue[];
}): Promise<void> {
	const {
		plugin,
		field,
		configuredValue,
		selectedSet,
		rootDir,
		realRootDir,
		firewakeDir,
		templates,
		seenTargets,
		files,
		issues,
	} = params;

	if (field.type !== "image" || field.output === undefined) return;

	const {
		id: pluginId,
		displayName: pluginDisplayName,
		kind: pluginKind,
	} = plugin.info.manifest;
	const templateId = `asset:${field.key}`;
	const templateKey = `${pluginId}/${templateId}`;
	const selected = selectedSet === undefined || selectedSet.has(templateKey);

	const trimmed = configuredValue?.trim() ?? "";
	const hasConfigured = trimmed.length > 0;
	if (!hasConfigured && field.defaultAsset === undefined) {
		return;
	}

	const sourceDisplay = hasConfigured
		? trimmed.replaceAll("\\", "/")
		: (field.defaultAsset ?? "");

	templates.push({
		key: templateKey,
		kind: "asset",
		pluginId,
		pluginDisplayName,
		pluginPackage: plugin.info.packageName,
		pluginKind,
		templateId,
		scope: "workspace",
		source: sourceDisplay,
		output: field.output,
		description: field.description ?? field.label,
		selected,
		fileCount: 1,
	});

	if (!selected) return;

	let sourceAbsolutePath: string;
	if (hasConfigured) {
		const resolved = await resolveWorkspaceAssetSource(
			rootDir,
			realRootDir,
			sourceDisplay,
		);
		if (!resolved.success) {
			issues.push({
				code: resolved.code,
				message: `Plugin "${pluginId}" asset "${field.key}": ${resolved.message}`,
				pluginId,
				templateId,
			});
			return;
		}
		sourceAbsolutePath = resolved.filePath;
	} else {
		const defaultAsset = field.defaultAsset;
		if (defaultAsset === undefined) {
			issues.push({
				code: "ASSET_NOT_FOUND",
				message: `Plugin "${pluginId}" asset "${field.key}" has no configured path and no defaultAsset.`,
				pluginId,
				templateId,
			});
			return;
		}
		const resolved = await resolvePluginAssetSource(
			plugin.pluginDir,
			defaultAsset,
		);
		if (!resolved.success) {
			for (const issue of resolved.issues) {
				issues.push({
					code:
						issue.code === "INVALID_TEMPLATE_SOURCE"
							? "INVALID_ASSET_SOURCE"
							: "ASSET_NOT_FOUND",
					message: `Plugin "${pluginId}" default asset "${field.key}": ${issue.message}`,
					pluginId,
					templateId,
				});
			}
			return;
		}
		sourceAbsolutePath = resolved.filePath;
	}

	const ext = extname(sourceAbsolutePath).toLowerCase();
	if (!isAllowedImageExtension(field, ext)) {
		issues.push({
			code: "INVALID_ASSET_SOURCE",
			message: `Plugin "${pluginId}" asset "${field.key}": extension "${ext || "(none)"}" is not allowed (accepted: ${allowedImageExtensions(field).join(", ")}).`,
			pluginId,
			templateId,
		});
		return;
	}

	const renderedOutput = renderImageOutputPath(field.output, ext);
	const targetCheck = validateOutputTarget(
		rootDir,
		firewakeDir,
		renderedOutput,
	);
	if (!targetCheck.success) {
		issues.push({
			code: "INVALID_OUTPUT_PATH",
			message: `Plugin "${pluginId}" asset "${field.key}": ${targetCheck.message}`,
			pluginId,
			templateId,
		});
		return;
	}

	const cleanupPaths: string[] = [];
	if (field.output.includes("{{extension}}")) {
		for (const candidateExt of allowedImageExtensions(field)) {
			if (candidateExt === ext) continue;
			const sibling = validateOutputTarget(
				rootDir,
				firewakeDir,
				renderImageOutputPath(field.output, candidateExt),
			);
			if (
				sibling.success &&
				sibling.absolutePath !== targetCheck.absolutePath &&
				(await targetExists(sibling.absolutePath))
			) {
				cleanupPaths.push(sibling.absolutePath);
			}
		}
	}

	// create-next-app leaves src/app/favicon.ico beside App Router icon.* files.
	const normalizedOutput = targetCheck.relativePath.replaceAll("\\", "/");
	if (/^src\/app\/icon\.[^/]+$/.test(normalizedOutput)) {
		const faviconIco = validateOutputTarget(
			rootDir,
			firewakeDir,
			"src/app/favicon.ico",
		);
		if (
			faviconIco.success &&
			faviconIco.absolutePath !== targetCheck.absolutePath &&
			(await targetExists(faviconIco.absolutePath))
		) {
			cleanupPaths.push(faviconIco.absolutePath);
		}
	}

	let byteLength: number | undefined;
	let previewDataUrl: string | undefined;
	try {
		const bytes = await readFile(sourceAbsolutePath);
		byteLength = bytes.byteLength;
		if (bytes.byteLength <= MAX_PLUGIN_IMAGE_BYTES) {
			previewDataUrl = bytesToImageDataUrl(bytes, ext);
		}
	} catch (error) {
		issues.push({
			code: "ASSET_NOT_FOUND",
			message:
				error instanceof Error
					? `Plugin "${pluginId}" asset "${field.key}" could not be read: ${error.message}`
					: `Plugin "${pluginId}" asset "${field.key}" could not be read.`,
			pluginId,
			templateId,
			filePath: sourceAbsolutePath,
		});
		return;
	}

	const planned: PlannedGeneratedFile = {
		kind: "asset",
		templateKey,
		pluginId,
		pluginDisplayName,
		pluginPackage: plugin.info.packageName,
		templateId,
		templateSource: sourceDisplay,
		outputPattern: field.output,
		scope: "workspace",
		relativePath: targetCheck.relativePath,
		absolutePath: targetCheck.absolutePath,
		sourcePath: sourceAbsolutePath,
		existedBefore: await targetExists(targetCheck.absolutePath),
		content: "",
		...(previewDataUrl !== undefined ? { previewDataUrl } : {}),
		...(byteLength !== undefined ? { byteLength } : {}),
		...(cleanupPaths.length > 0 ? { cleanupPaths } : {}),
	};

	const conflictKey = targetCheck.relativePath.toLowerCase();
	const existing = seenTargets.get(conflictKey);
	if (existing !== undefined) {
		issues.push({
			code: "GENERATION_PATH_CONFLICT",
			message: `Output path "${planned.relativePath}" is targeted by both "${existing.pluginId}/${existing.templateId}" and "${planned.pluginId}/${planned.templateId}".`,
			filePath: planned.absolutePath,
			pluginId,
			templateId,
		});
		return;
	}

	seenTargets.set(conflictKey, planned);
	files.push(planned);
}

export async function planGeneration(
	options: PlanGenerationOptions,
): Promise<PlanGenerationResult> {
	const rootDir = resolve(options.rootDirectory);
	const firewakeDir = workspaceConfigDirectory(rootDir);
	const selectedSet =
		options.selectedTemplates !== undefined
			? new Set(options.selectedTemplates)
			: undefined;

	const workspaceResult = await loadWorkspace(rootDir);
	if (!workspaceResult.success) {
		return {
			success: false,
			issues: workspaceResult.issues.map(({ code, message }) => ({
				code,
				message,
			})),
		};
	}

	const modelsResult = await loadModels(rootDir);
	if (!modelsResult.success) {
		return {
			success: false,
			issues: modelsResult.issues.map((issue) => ({
				code: issue.code,
				message: issue.message,
				...(issue.filePath !== undefined ? { filePath: issue.filePath } : {}),
			})),
		};
	}

	const pluginsResult = await loadDeclaredPlugins(
		rootDir,
		workspaceResult.workspace.config.type,
	);
	if (!pluginsResult.success) {
		return pluginsResult;
	}

	let realRootDir = rootDir;
	try {
		realRootDir = await realpath(rootDir);
	} catch {
		realRootDir = rootDir;
	}

	let realFirewakeDir = firewakeDir;
	try {
		realFirewakeDir = await realpath(firewakeDir);
	} catch {
		realFirewakeDir = firewakeDir;
	}

	const contextResult = buildWorkspaceTemplateContext(
		workspaceResult.workspace,
		modelsResult.models,
		pluginsResult.plugins.map((entry) => entry.info),
	);
	const workspaceContext = contextResult.context;

	const templates: PlannedTemplateSummary[] = [];
	const files: PlannedGeneratedFile[] = [];
	const issues: GenerationIssue[] = [];
	const seenTargets = new Map<string, PlannedGeneratedFile>();

	for (const plugin of pluginsResult.plugins) {
		const {
			id: pluginId,
			displayName: pluginDisplayName,
			kind: pluginKind,
			templates: pluginTemplates = [],
			config: pluginConfig,
			customIdentifierStart: pluginStart,
			customIdentifierEnd: pluginEnd,
		} = plugin.info.manifest;
		const workspacePluginValues =
			workspaceResult.workspace.config.plugins?.[pluginId];
		const workspaceStart = readWorkspaceCustomIdentifier(
			pluginId,
			workspacePluginValues,
			"customIdentifierStart",
		);
		const workspaceEnd = readWorkspaceCustomIdentifier(
			pluginId,
			workspacePluginValues,
			"customIdentifierEnd",
		);
		if (!workspaceStart.success) {
			issues.push({
				code: "INVALID_CUSTOM_IDENTIFIER",
				message: workspaceStart.message,
				pluginId,
			});
		}
		if (!workspaceEnd.success) {
			issues.push({
				code: "INVALID_CUSTOM_IDENTIFIER",
				message: workspaceEnd.message,
				pluginId,
			});
		}
		if (!workspaceStart.success || !workspaceEnd.success) {
			continue;
		}

		for (const field of pluginConfig?.fields ?? []) {
			if (field.type !== "image") continue;
			const rawValue = workspacePluginValues?.[field.key];
			await planPluginImageField({
				plugin,
				field,
				configuredValue: typeof rawValue === "string" ? rawValue : undefined,
				selectedSet,
				rootDir,
				realRootDir,
				firewakeDir,
				templates,
				seenTargets,
				files,
				issues,
			});
		}

		for (const template of pluginTemplates) {
			const templateKey = `${pluginId}/${template.id}`;
			const selected =
				selectedSet === undefined || selectedSet.has(templateKey);
			const customIdentifiers = resolveCustomIdentifiers({
				templateType: template.type,
				pluginStart,
				pluginEnd,
				workspaceStart: workspaceStart.config,
				workspaceEnd: workspaceEnd.config,
			});
			const pairValidation = validateCustomIdentifierPair(
				customIdentifiers.start,
				customIdentifiers.end,
			);
			if (!pairValidation.valid) {
				issues.push({
					code: "INVALID_CUSTOM_IDENTIFIER",
					message: `Plugin "${pluginId}" template "${template.id}": ${pairValidation.message}`,
					pluginId,
					templateId: template.id,
				});
			}

			templates.push({
				key: templateKey,
				kind: "template",
				pluginId,
				pluginDisplayName,
				pluginPackage: plugin.info.packageName,
				pluginKind,
				templateId: template.id,
				...(template.type !== undefined ? { templateType: template.type } : {}),
				scope: template.scope,
				source: template.source,
				output: template.output,
				...(template.description !== undefined
					? { description: template.description }
					: {}),
				customIdentifiers,
				selected,
				fileCount:
					template.scope === "workspace" ? 1 : workspaceContext.entities.length,
			});

			if (!selected || !pairValidation.valid) continue;

			await planTemplateFiles({
				plugin,
				template,
				templateKey,
				customIdentifiers,
				workspaceContext,
				rootDir,
				realRootDir,
				firewakeDir,
				realFirewakeDir,
				seenTargets,
				files,
				issues,
			});
		}
	}

	if (issues.length > 0) {
		return { success: false, issues };
	}

	const writeTargets = new Set(files.map((file) => file.absolutePath));
	for (const file of files) {
		if (file.cleanupPaths === undefined || file.cleanupPaths.length === 0) {
			continue;
		}
		const filtered = file.cleanupPaths.filter(
			(path) => !writeTargets.has(path),
		);
		if (filtered.length === 0) {
			delete file.cleanupPaths;
		} else {
			file.cleanupPaths = filtered;
		}
	}

	const warnings: GenerationWarning[] = [
		...modelsResult.warnings,
		...contextResult.warnings.map((warning): GenerationWarning => {
			const pluginId =
				typeof warning.path[1] === "string" ? warning.path[1] : undefined;
			return {
				code: warning.code,
				message: warning.message,
				path: warning.path,
				...(pluginId !== undefined ? { pluginId } : {}),
			};
		}),
	];

	return {
		success: true,
		templates,
		files,
		pluginCount: pluginsResult.plugins.length,
		templateCount: templates.length,
		modelCount: modelsResult.models.length,
		warnings,
	};
}
