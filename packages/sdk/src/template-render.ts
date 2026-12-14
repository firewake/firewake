import { readFile, realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { camelCase, kebabCase, pascalCase, snakeCase } from "change-case";
import Handlebars from "handlebars";
import isPathInside from "is-path-inside";

import type { TemplateRenderContext } from "./template-context";

export type TemplateRenderIssueCode =
	| "TEMPLATE_RENDER_ERROR"
	| "TEMPLATE_SYNTAX_ERROR"
	| "TEMPLATE_NOT_FOUND"
	| "INVALID_TEMPLATE_SOURCE";

export interface TemplateRenderIssue {
	code: TemplateRenderIssueCode;
	message: string;
}

export type RenderTemplateStringResult =
	| { success: true; output: string }
	| { success: false; issues: TemplateRenderIssue[] };

export type ValidateTemplateSyntaxResult =
	| { success: true }
	| { success: false; issues: TemplateRenderIssue[] };

export type CompileTemplateResult =
	| {
			success: true;
			render: (context: TemplateRenderContext) => RenderTemplateStringResult;
	  }
	| { success: false; issues: TemplateRenderIssue[] };

export type ReadPluginTemplateSourceResult =
	| { success: true; filePath: string; content: string }
	| { success: false; issues: TemplateRenderIssue[] };

function createTemplateEngine(): typeof Handlebars {
	const engine = Handlebars.create();

	engine.registerHelper("pascalCase", (value: unknown) =>
		pascalCase(String(value ?? "")),
	);
	engine.registerHelper("camelCase", (value: unknown) =>
		camelCase(String(value ?? "")),
	);
	engine.registerHelper("kebabCase", (value: unknown) =>
		kebabCase(String(value ?? "")),
	);
	engine.registerHelper("snakeCase", (value: unknown) =>
		snakeCase(String(value ?? "")),
	);
	engine.registerHelper(
		"eq",
		(left: unknown, right: unknown) => left === right,
	);
	engine.registerHelper("json", (value: unknown) => JSON.stringify(value));

	return engine;
}

const templateEngine = createTemplateEngine();

const COMPILE_OPTIONS: CompileOptions = {
	noEscape: true,
	strict: true,
};

export function compileTemplate(template: string): CompileTemplateResult {
	try {
		const ast = templateEngine.parse(template);
		const compiled = templateEngine.compile(ast, COMPILE_OPTIONS);
		return {
			success: true,
			render: (context) => {
				try {
					return { success: true, output: compiled(context) };
				} catch (error) {
					return {
						success: false,
						issues: [
							{
								code: "TEMPLATE_RENDER_ERROR",
								message:
									error instanceof Error
										? error.message
										: "Failed to render template.",
							},
						],
					};
				}
			},
		};
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "TEMPLATE_SYNTAX_ERROR",
					message:
						error instanceof Error
							? error.message
							: "Template failed Handlebars syntax validation.",
				},
			],
		};
	}
}

export function validateTemplateSyntax(
	template: string,
): ValidateTemplateSyntaxResult {
	const compiled = compileTemplate(template);
	return compiled.success
		? { success: true }
		: { success: false, issues: compiled.issues };
}

export function renderTemplateString(
	template: string,
	context: TemplateRenderContext,
): RenderTemplateStringResult {
	const compiled = compileTemplate(template);
	if (!compiled.success) return compiled;
	return compiled.render(context);
}

function errorCode(error: unknown): string | undefined {
	return error !== null &&
		typeof error === "object" &&
		"code" in error &&
		typeof error.code === "string"
		? error.code
		: undefined;
}

export async function readPluginTemplateSource(
	pluginDirectory: string,
	source: string,
): Promise<ReadPluginTemplateSourceResult> {
	const pluginDir = resolve(pluginDirectory);
	const candidate = resolve(pluginDir, source);

	if (!isPathInside(candidate, pluginDir)) {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_TEMPLATE_SOURCE",
					message: `Template source "${source}" must resolve inside the plugin directory.`,
				},
			],
		};
	}

	let realPluginDir: string;
	let realCandidate: string;
	try {
		realPluginDir = await realpath(pluginDir);
		realCandidate = await realpath(candidate);
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "TEMPLATE_NOT_FOUND",
					message:
						errorCode(error) === "ENOENT"
							? `Template file "${source}" was not found in plugin directory.`
							: `Could not resolve template file "${source}".`,
				},
			],
		};
	}

	if (!isPathInside(realCandidate, realPluginDir)) {
		return {
			success: false,
			issues: [
				{
					code: "INVALID_TEMPLATE_SOURCE",
					message: `Template source "${source}" resolves outside the plugin directory.`,
				},
			],
		};
	}

	try {
		const content = await readFile(realCandidate, "utf8");
		return {
			success: true,
			filePath: realCandidate,
			content,
		};
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "TEMPLATE_NOT_FOUND",
					message:
						errorCode(error) === "EISDIR"
							? `Template source "${source}" is a directory, not a file.`
							: error instanceof Error
								? `Failed to read template file "${source}": ${error.message}`
								: `Failed to read template file "${source}".`,
				},
			],
		};
	}
}
