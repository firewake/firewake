import { z } from "zod";

export const CUSTOM_IDENTIFIER_PLACEHOLDER = "{{Identifier}}" as const;

export const DEFAULT_CUSTOM_IDENTIFIER_START =
	`# Custom ${CUSTOM_IDENTIFIER_PLACEHOLDER} START` as const;

export const DEFAULT_CUSTOM_IDENTIFIER_END =
	`# Custom ${CUSTOM_IDENTIFIER_PLACEHOLDER} END` as const;

export const TEMPLATE_TYPE_PATTERN = /^[a-z][a-z0-9_-]*$/;

export const CUSTOM_REGION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const RESERVED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const templateTypeSchema = z
	.string()
	.trim()
	.regex(
		TEMPLATE_TYPE_PATTERN,
		"Template type must be lowercase starting with a letter and contain only letters, digits, underscores, or hyphens (e.g. 'ts', 'tsx', 'html').",
	)
	.refine(
		(value) => !RESERVED_KEYS.has(value),
		"Template type must not use a reserved JavaScript property name.",
	)
	.refine(
		(value) => value !== "default",
		'Template type must not be "default" (reserved for fallback identifier maps).',
	);

const customIdentifierMapKeySchema = z
	.string()
	.trim()
	.regex(
		TEMPLATE_TYPE_PATTERN,
		"Identifier map keys must be lowercase starting with a letter (e.g. 'default', 'ts', 'tsx', 'html').",
	)
	.refine(
		(value) => !RESERVED_KEYS.has(value),
		"Identifier map key must not use a reserved JavaScript property name.",
	);

export const customIdentifierPatternSchema = z
	.string()
	.superRefine((value, ctx) => {
		if (/[\0\r\n]/.test(value)) {
			ctx.addIssue({
				code: "custom",
				message:
					"Custom identifier pattern must be a single line without line breaks or null characters.",
			});
			return;
		}

		const trimmed = value.trim();
		if (trimmed.length === 0) {
			ctx.addIssue({
				code: "custom",
				message: "Custom identifier pattern must not be empty.",
			});
			return;
		}

		const parts = trimmed.split(CUSTOM_IDENTIFIER_PLACEHOLDER);
		if (parts.length !== 2) {
			ctx.addIssue({
				code: "custom",
				message: `Custom identifier pattern must contain "${CUSTOM_IDENTIFIER_PLACEHOLDER}" exactly once.`,
			});
			return;
		}

		const prefix = parts[0] ?? "";
		const suffix = parts[1] ?? "";
		if (prefix.trim().length === 0 && suffix.trim().length === 0) {
			ctx.addIssue({
				code: "custom",
				message: `Custom identifier pattern must include non-whitespace text around "${CUSTOM_IDENTIFIER_PLACEHOLDER}".`,
			});
		}
	})
	.transform((value) => value.trim());

export const customIdentifierMapSchema = z
	.record(z.string(), customIdentifierPatternSchema)
	.superRefine((entries, ctx) => {
		const keys = Object.keys(entries);
		if (keys.length === 0) {
			ctx.addIssue({
				code: "custom",
				message:
					"Custom identifier map must declare at least one template type or default entry.",
			});
			return;
		}

		for (const key of keys) {
			const keyResult = customIdentifierMapKeySchema.safeParse(key);
			if (!keyResult.success) {
				ctx.addIssue({
					code: "custom",
					path: [key],
					message:
						keyResult.error.issues[0]?.message ??
						`Invalid identifier map key "${key}".`,
				});
			}
		}
	});

export const customIdentifierConfigSchema = z.union([
	customIdentifierPatternSchema,
	customIdentifierMapSchema,
]);

export type CustomIdentifierConfig = string | Record<string, string>;

export type CustomIdentifierSource =
	| "workspace-type"
	| "workspace-default"
	| "plugin-type"
	| "plugin-default"
	| "builtin-default";

export interface ResolvedCustomIdentifiers {
	start: string;
	end: string;
	startSource: CustomIdentifierSource;
	endSource: CustomIdentifierSource;
}

export interface ParsedCustomIdentifierPattern {
	pattern: string;
	prefix: string;
	suffix: string;
}

export type CustomIdentifierLineMatch =
	| { matched: true; id: string }
	| { matched: false; invalidId?: string };

export function parseCustomIdentifierPattern(
	pattern: string,
): ParsedCustomIdentifierPattern {
	const trimmed = pattern.trim();
	const index = trimmed.indexOf(CUSTOM_IDENTIFIER_PLACEHOLDER);
	if (index === -1) {
		throw new Error(
			`Custom identifier pattern "${pattern}" does not contain "${CUSTOM_IDENTIFIER_PLACEHOLDER}".`,
		);
	}
	return {
		pattern: trimmed,
		prefix: trimmed.slice(0, index),
		suffix: trimmed.slice(index + CUSTOM_IDENTIFIER_PLACEHOLDER.length),
	};
}

export function isValidCustomRegionId(id: string): boolean {
	return CUSTOM_REGION_ID_PATTERN.test(id);
}

export function renderCustomIdentifier(pattern: string, id: string): string {
	if (!isValidCustomRegionId(id)) {
		throw new Error(
			`Invalid protected region identifier "${id}". Identifiers must start with a letter or digit and contain only letters, digits, ".", "_", ":", or "-".`,
		);
	}
	return pattern.trim().replace(CUSTOM_IDENTIFIER_PLACEHOLDER, id);
}

export function matchCustomIdentifierLine(
	lineText: string,
	parsed: ParsedCustomIdentifierPattern,
): CustomIdentifierLineMatch {
	const trimmed = lineText.replace(/^[ \t]+|[ \t]+$/g, "");
	const minLength = parsed.prefix.length + parsed.suffix.length;
	if (
		trimmed.length < minLength ||
		!trimmed.startsWith(parsed.prefix) ||
		!trimmed.endsWith(parsed.suffix)
	) {
		return { matched: false };
	}

	const id = trimmed.slice(
		parsed.prefix.length,
		trimmed.length - parsed.suffix.length,
	);
	if (isValidCustomRegionId(id)) {
		return { matched: true, id };
	}

	// Only treat non-matching inner text as an invalid marker when both sides
	// carry literal delimiter text (e.g. "// Custom ... START"), so suffix-less
	// patterns like "// START {{Identifier}}" do not flag normal prose comments.
	if (parsed.prefix.trim().length > 0 && parsed.suffix.trim().length > 0) {
		return { matched: false, invalidId: id };
	}

	return { matched: false };
}

export function validateCustomIdentifierPair(
	startPattern: string,
	endPattern: string,
): { valid: true } | { valid: false; message: string } {
	const parsedStart = customIdentifierPatternSchema.safeParse(startPattern);
	if (!parsedStart.success) {
		return {
			valid: false,
			message: `Invalid start pattern: ${parsedStart.error.issues[0]?.message ?? "invalid pattern"}`,
		};
	}

	const parsedEnd = customIdentifierPatternSchema.safeParse(endPattern);
	if (!parsedEnd.success) {
		return {
			valid: false,
			message: `Invalid end pattern: ${parsedEnd.error.issues[0]?.message ?? "invalid pattern"}`,
		};
	}

	const start = parseCustomIdentifierPattern(parsedStart.data);
	const end = parseCustomIdentifierPattern(parsedEnd.data);

	if (start.pattern === end.pattern) {
		return {
			valid: false,
			message: `Start and end custom identifier patterns must differ (both are "${start.pattern}").`,
		};
	}

	const prefixesCompatible =
		start.prefix.startsWith(end.prefix) || end.prefix.startsWith(start.prefix);
	const suffixesCompatible =
		start.suffix.endsWith(end.suffix) || end.suffix.endsWith(start.suffix);

	if (prefixesCompatible && suffixesCompatible) {
		const longPrefix =
			start.prefix.length >= end.prefix.length ? start.prefix : end.prefix;
		const longSuffix =
			start.suffix.length >= end.suffix.length ? start.suffix : end.suffix;
		const witness = `${longPrefix}Region${longSuffix}`;
		const startMatch = matchCustomIdentifierLine(witness, start);
		const endMatch = matchCustomIdentifierLine(witness, end);
		if (startMatch.matched && endMatch.matched) {
			return {
				valid: false,
				message: `Start pattern "${start.pattern}" and end pattern "${end.pattern}" are ambiguous (for example "${witness}" matches both).`,
			};
		}
	}

	return { valid: true };
}

function lookupTypeOverride(
	config: CustomIdentifierConfig | undefined,
	templateType: string | undefined,
): string | undefined {
	if (
		templateType === undefined ||
		config === undefined ||
		typeof config === "string"
	) {
		return undefined;
	}
	return Object.hasOwn(config, templateType) ? config[templateType] : undefined;
}

function lookupDefaultOverride(
	config: CustomIdentifierConfig | undefined,
): string | undefined {
	if (config === undefined) return undefined;
	if (typeof config === "string") return config;
	return Object.hasOwn(config, "default") ? config.default : undefined;
}

function resolveSingleMarker(params: {
	templateType: string | undefined;
	workspace: CustomIdentifierConfig | undefined;
	plugin: CustomIdentifierConfig | undefined;
	builtinDefault: string;
}): { pattern: string; source: CustomIdentifierSource } {
	const workspaceType = lookupTypeOverride(
		params.workspace,
		params.templateType,
	);
	if (workspaceType !== undefined) {
		return { pattern: workspaceType.trim(), source: "workspace-type" };
	}

	const workspaceDefault = lookupDefaultOverride(params.workspace);
	if (workspaceDefault !== undefined) {
		return { pattern: workspaceDefault.trim(), source: "workspace-default" };
	}

	const pluginType = lookupTypeOverride(params.plugin, params.templateType);
	if (pluginType !== undefined) {
		return { pattern: pluginType.trim(), source: "plugin-type" };
	}

	const pluginDefault = lookupDefaultOverride(params.plugin);
	if (pluginDefault !== undefined) {
		return { pattern: pluginDefault.trim(), source: "plugin-default" };
	}

	return { pattern: params.builtinDefault, source: "builtin-default" };
}

export interface ResolveCustomIdentifiersOptions {
	templateType?: string | undefined;
	pluginStart?: CustomIdentifierConfig | undefined;
	pluginEnd?: CustomIdentifierConfig | undefined;
	workspaceStart?: CustomIdentifierConfig | undefined;
	workspaceEnd?: CustomIdentifierConfig | undefined;
}

/**
 * Resolve effective start/end marker patterns for a template.
 * Precedence per marker:
 *   1. Workspace YAML type override (when template declares a `type`)
 *   2. Workspace YAML default (scalar or `default` map key)
 *   3. Plugin manifest type override (when template declares a `type`)
 *   4. Plugin manifest default (scalar or `default` map key)
 *   5. Built-in Firewake default
 */
export function resolveCustomIdentifiers(
	options: ResolveCustomIdentifiersOptions,
): ResolvedCustomIdentifiers {
	const start = resolveSingleMarker({
		templateType: options.templateType,
		workspace: options.workspaceStart,
		plugin: options.pluginStart,
		builtinDefault: DEFAULT_CUSTOM_IDENTIFIER_START,
	});
	const end = resolveSingleMarker({
		templateType: options.templateType,
		workspace: options.workspaceEnd,
		plugin: options.pluginEnd,
		builtinDefault: DEFAULT_CUSTOM_IDENTIFIER_END,
	});

	return {
		start: start.pattern,
		end: end.pattern,
		startSource: start.source,
		endSource: end.source,
	};
}

export function cloneCustomIdentifierConfig(
	config: CustomIdentifierConfig,
): CustomIdentifierConfig {
	return typeof config === "string" ? config : { ...config };
}

export function collectCustomIdentifierTypes(
	templateTypes: readonly (string | undefined)[],
	...configs: readonly (CustomIdentifierConfig | undefined)[]
): string[] {
	const types = new Set<string>();
	for (const templateType of templateTypes) {
		if (templateType !== undefined) types.add(templateType);
	}
	for (const config of configs) {
		if (config !== undefined && typeof config !== "string") {
			for (const key of Object.keys(config)) {
				if (key !== "default") types.add(key);
			}
		}
	}
	return Array.from(types).sort((left, right) => left.localeCompare(right));
}
