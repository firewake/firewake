import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
	checkPlugin,
	DEFAULT_CUSTOM_IDENTIFIER_END,
	DEFAULT_CUSTOM_IDENTIFIER_START,
	parsePluginPackageJson,
	renderTemplateString,
	resolveCustomIdentifiers,
	validateTemplateSyntax,
} from "../dist/index.mjs";

const nextjsPluginDir = fileURLToPath(
	new URL("../../../plugins/nextjs", import.meta.url),
);

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-sdk-tpl-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

test("parsePluginPackageJson validates firewake.templates and rejects duplicate ids or invalid scopes", () => {
	const valid = parsePluginPackageJson({
		name: "firewake-plugin-demo",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "demo",
			kind: "integration",
			displayName: "Demo",
			templates: [
				{
					id: "entity-types",
					source: "templates/entity.ts.hbs",
					scope: "entity",
					output: "src/models/{{entity.name}}.ts",
					description: "Entity types",
					futureRule: "ignored-for-forward-compat",
				},
				{
					id: "barrel",
					source: "templates/index.ts.hbs",
					scope: "workspace",
					output: "src/models/index.ts",
				},
			],
		},
	});

	assert.equal(valid.success, true);
	if (valid.success) {
		assert.equal(valid.plugin.manifest.templates?.length, 2);
		assert.equal(valid.plugin.manifest.templates?.[0]?.scope, "entity");
		assert.equal(valid.plugin.manifest.templates?.[1]?.scope, "workspace");
	}

	const duplicateId = parsePluginPackageJson({
		name: "firewake-plugin-demo",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "demo",
			kind: "integration",
			displayName: "Demo",
			templates: [
				{
					id: "dup",
					source: "templates/a.hbs",
					scope: "workspace",
					output: "a.ts",
				},
				{
					id: "dup",
					source: "templates/b.hbs",
					scope: "workspace",
					output: "b.ts",
				},
			],
		},
	});
	assert.equal(duplicateId.success, false);
	if (!duplicateId.success) {
		assert.equal(duplicateId.issues[0]?.code, "PLUGIN_INVALID");
		assert.match(duplicateId.issues[0]?.message ?? "", /Duplicate template id/);
	}

	const invalidScope = parsePluginPackageJson({
		name: "firewake-plugin-demo",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "demo",
			kind: "integration",
			displayName: "Demo",
			templates: [
				{
					id: "bad-scope",
					source: "templates/a.hbs",
					scope: "attribute",
					output: "a.ts",
				},
			],
		},
	});
	assert.equal(invalidScope.success, false);
});

test("renderTemplateString supports change-case/eq/json helpers and enforces strict mode", () => {
	const context = {
		workspace: {
			name: "my-bakery",
			schemaVersion: 1,
			type: null,
			plugins: { nextjs: { title: "My Bakery", description: null } },
		},
		entities: [],
		entity: {
			name: "blog-post",
			description: null,
			attributes: [
				{
					name: "published_at",
					type: "date",
					required: true,
					unique: false,
					description: null,
					values: null,
					default: null,
				},
				{
					name: "status",
					type: "enum",
					required: false,
					unique: false,
					description: "Workflow state",
					values: ["draft", "published"],
					default: "draft",
				},
			],
			relations: [],
			relationTargets: [],
		},
	};

	const rendered = renderTemplateString(
		[
			"{{pascalCase entity.name}}",
			"{{camelCase entity.name}}",
			"{{kebabCase workspace.name}}",
			"{{snakeCase entity.name}}",
			"{{#if entity.description}}DESC{{else}}NO_DESC{{/if}}",
			'{{#each entity.attributes}}{{camelCase name}}:{{#if (eq type "enum")}}{{json values}}{{else}}{{type}}{{/if}};{{/each}}',
		].join("|"),
		context,
	);

	assert.equal(rendered.success, true);
	if (rendered.success) {
		assert.equal(
			rendered.output,
			'BlogPost|blogPost|my-bakery|blog_post|NO_DESC|publishedAt:date;status:["draft","published"];',
		);
	}

	const unknownField = renderTemplateString("{{entity.doesNotExist}}", context);
	assert.equal(unknownField.success, false);
	if (!unknownField.success) {
		assert.equal(unknownField.issues[0]?.code, "TEMPLATE_RENDER_ERROR");
	}

	const badSyntax = validateTemplateSyntax("{{#if entity.name}}unclosed");
	assert.equal(badSyntax.success, false);
	if (!badSyntax.success) {
		assert.equal(badSyntax.issues[0]?.code, "TEMPLATE_SYNTAX_ERROR");
	}
});

test("checkPlugin validates official @firewake/plugin-nextjs templates", async () => {
	const result = await checkPlugin(nextjsPluginDir);
	assert.equal(result.success, true, JSON.stringify(result.issues, null, 2));
	assert.deepEqual(result.checkedTemplates, [
		"globals-css",
		"root-layout",
		"home-page",
		"entity-types",
		"entity-index",
	]);
	assert.deepEqual(
		result.plugin?.manifest.config?.fields.map((field) => field.key),
		[
			"title",
			"description",
			"logo",
			"favicon",
			"primaryColor",
			"primaryForeground",
		],
	);
	assert.deepEqual(
		result.plugin?.manifest.templates?.map((template) => template.type),
		["css", "tsx", "tsx", "ts", "ts"],
	);
	assert.deepEqual(result.plugin?.manifest.customIdentifierStart, {
		ts: "// Custom {{Identifier}} START",
		tsx: "// Custom {{Identifier}} START",
		css: "/* Custom {{Identifier}} START */",
	});
	assert.deepEqual(result.plugin?.manifest.customIdentifierEnd, {
		ts: "// Custom {{Identifier}} END",
		tsx: "// Custom {{Identifier}} END",
		css: "/* Custom {{Identifier}} END */",
	});
});

test("parsePluginPackageJson validates firewake.config.fields and rejects duplicates or invalid definitions", () => {
	const valid = parsePluginPackageJson({
		name: "firewake-plugin-meta",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "meta",
			kind: "integration",
			displayName: "Meta",
			config: {
				fields: [
					{
						key: "title",
						type: "string",
						label: "Page title",
						description: "Browser tab title",
						placeholder: "My App",
						required: false,
						studio: { placement: "project", futureOption: true },
						futureFieldOption: true,
					},
					{
						key: "description",
						type: "text",
						label: "Meta description",
						default: "Default description",
						studio: { placement: "project" },
					},
				],
			},
		},
	});

	assert.equal(valid.success, true);
	if (valid.success) {
		assert.equal(valid.plugin.manifest.config?.fields.length, 2);
		assert.equal(
			valid.plugin.manifest.config?.fields[0]?.studio?.placement,
			"project",
		);
		assert.equal(
			valid.plugin.manifest.config?.fields[1]?.default,
			"Default description",
		);
	}

	const duplicateKey = parsePluginPackageJson({
		name: "firewake-plugin-meta",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "meta",
			kind: "integration",
			displayName: "Meta",
			config: {
				fields: [
					{ key: "title", type: "string", label: "Title 1" },
					{ key: "title", type: "text", label: "Title 2" },
				],
			},
		},
	});
	assert.equal(duplicateKey.success, false);
	if (!duplicateKey.success) {
		assert.equal(duplicateKey.issues[0]?.code, "PLUGIN_INVALID");
		assert.match(
			duplicateKey.issues[0]?.message ?? "",
			/Duplicate config field key/,
		);
	}

	const badType = parsePluginPackageJson({
		name: "firewake-plugin-meta",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "meta",
			kind: "integration",
			displayName: "Meta",
			config: {
				fields: [{ key: "count", type: "number", label: "Count" }],
			},
		},
	});
	assert.equal(badType.success, false);

	const badPlacement = parsePluginPackageJson({
		name: "firewake-plugin-meta",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "meta",
			kind: "integration",
			displayName: "Meta",
			config: {
				fields: [
					{
						key: "title",
						type: "string",
						label: "Title",
						studio: { placement: "sidebar" },
					},
				],
			},
		},
	});
	assert.equal(badPlacement.success, false);

	const reservedKey = parsePluginPackageJson({
		name: "firewake-plugin-meta",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "meta",
			kind: "integration",
			displayName: "Meta",
			config: {
				fields: [{ key: "constructor", type: "string", label: "Bad" }],
			},
		},
	});
	assert.equal(reservedKey.success, false);

	const validBrand = parsePluginPackageJson({
		name: "firewake-plugin-brand",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "brand",
			kind: "integration",
			displayName: "Brand",
			config: {
				fields: [
					{
						key: "logo",
						type: "image",
						label: "Logo",
						accept: [".svg", ".png"],
						output: "public/brand/logo{{extension}}",
						defaultAsset: "assets/default-logo.svg",
						studio: { placement: "project" },
					},
					{
						key: "primaryColor",
						type: "color",
						label: "Primary color",
						default: "#e25822",
						studio: { placement: "project" },
					},
				],
			},
		},
	});
	assert.equal(validBrand.success, true, JSON.stringify(validBrand, null, 2));
	if (validBrand.success) {
		assert.deepEqual(validBrand.plugin.manifest.config?.fields[0]?.accept, [
			".svg",
			".png",
		]);
		assert.equal(
			validBrand.plugin.manifest.config?.fields[0]?.output,
			"public/brand/logo{{extension}}",
		);
		assert.equal(
			validBrand.plugin.manifest.config?.fields[0]?.defaultAsset,
			"assets/default-logo.svg",
		);
		assert.equal(
			validBrand.plugin.manifest.config?.fields[1]?.default,
			"#e25822",
		);
	}

	const imageMissingOutput = parsePluginPackageJson({
		name: "firewake-plugin-brand",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "brand",
			kind: "integration",
			displayName: "Brand",
			config: {
				fields: [{ key: "logo", type: "image", label: "Logo" }],
			},
		},
	});
	assert.equal(imageMissingOutput.success, false);

	const imageReservedOutput = parsePluginPackageJson({
		name: "firewake-plugin-brand",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "brand",
			kind: "integration",
			displayName: "Brand",
			config: {
				fields: [
					{
						key: "logo",
						type: "image",
						label: "Logo",
						output: "firewake/logo{{extension}}",
					},
				],
			},
		},
	});
	assert.equal(imageReservedOutput.success, false);

	const imageBadDefaultExt = parsePluginPackageJson({
		name: "firewake-plugin-brand",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "brand",
			kind: "integration",
			displayName: "Brand",
			config: {
				fields: [
					{
						key: "logo",
						type: "image",
						label: "Logo",
						accept: [".png"],
						output: "public/brand/logo{{extension}}",
						defaultAsset: "assets/logo.svg",
					},
				],
			},
		},
	});
	assert.equal(imageBadDefaultExt.success, false);

	const badColorDefault = parsePluginPackageJson({
		name: "firewake-plugin-brand",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "brand",
			kind: "integration",
			displayName: "Brand",
			config: {
				fields: [
					{
						key: "primaryColor",
						type: "color",
						label: "Primary",
						default: "orange",
					},
				],
			},
		},
	});
	assert.equal(badColorDefault.success, false);
});

test("checkPlugin rejects missing defaultAsset files on image config fields", async (t) => {
	const base = tempDir(t);
	const pluginDir = join(base, "missing-asset-plugin");
	mkdirSync(pluginDir, { recursive: true });
	writeFileSync(
		join(pluginDir, "package.json"),
		JSON.stringify({
			name: "firewake-plugin-missing-asset",
			version: "0.1.0",
			firewake: {
				pluginVersion: 1,
				id: "missing-asset",
				kind: "integration",
				displayName: "Missing Asset",
				config: {
					fields: [
						{
							key: "logo",
							type: "image",
							label: "Logo",
							accept: [".svg"],
							output: "public/brand/logo{{extension}}",
							defaultAsset: "assets/does-not-exist.svg",
						},
					],
				},
			},
		}),
	);

	const result = await checkPlugin(pluginDir);
	assert.equal(result.success, false);
	assert.ok(result.issues.some((issue) => issue.code === "TEMPLATE_NOT_FOUND"));
});

test("checkPlugin rejects missing templates, syntax errors, and path escapes", async (t) => {
	const base = tempDir(t);
	const outsideFile = join(base, "secret.hbs");
	writeFileSync(outsideFile, "secret");

	const pluginDir = join(base, "bad-plugin");
	mkdirSync(join(pluginDir, "templates"), { recursive: true });
	writeFileSync(
		join(pluginDir, "templates", "broken.hbs"),
		"{{#if entity.name}}missing-end",
	);

	let symlinkCreated = false;
	try {
		symlinkSync(outsideFile, join(pluginDir, "templates", "link.hbs"));
		symlinkCreated = true;
	} catch {
		// Symlinks may require elevated privileges on some Windows setups.
	}

	const templates = [
		{
			id: "missing",
			source: "templates/does-not-exist.hbs",
			scope: "workspace",
			output: "out/a.ts",
		},
		{
			id: "broken",
			source: "templates/broken.hbs",
			scope: "workspace",
			output: "out/b.ts",
		},
		{
			id: "escape",
			source: "../secret.hbs",
			scope: "workspace",
			output: "out/c.ts",
		},
	];

	if (symlinkCreated) {
		templates.push({
			id: "symlink-escape",
			source: "templates/link.hbs",
			scope: "workspace",
			output: "out/d.ts",
		});
	}

	writeFileSync(
		join(pluginDir, "package.json"),
		JSON.stringify({
			name: "firewake-plugin-bad",
			version: "0.1.0",
			firewake: {
				pluginVersion: 1,
				id: "bad",
				kind: "integration",
				displayName: "Bad",
				templates,
			},
		}),
	);

	const result = await checkPlugin(pluginDir);
	assert.equal(result.success, false);
	const codes = result.issues.map((issue) => issue.code);
	assert.ok(codes.includes("TEMPLATE_NOT_FOUND"));
	assert.ok(codes.includes("TEMPLATE_SYNTAX_ERROR"));
	assert.ok(codes.includes("INVALID_TEMPLATE_SOURCE"));
	if (symlinkCreated) {
		assert.equal(
			result.issues.filter((i) => i.code === "INVALID_TEMPLATE_SOURCE").length,
			2,
		);
	}
});

test("parsePluginPackageJson validates template types and customIdentifierStart/End rules", () => {
	const valid = parsePluginPackageJson({
		name: "firewake-plugin-regions",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "regions",
			kind: "integration",
			displayName: "Regions",
			customIdentifierStart: {
				default: "# Custom {{Identifier}} START",
				ts: "// Custom {{Identifier}} START",
				html: "<!-- Custom {{Identifier}} START -->",
			},
			customIdentifierEnd: {
				default: "# Custom {{Identifier}} END",
				ts: "// Custom {{Identifier}} END",
				html: "<!-- Custom {{Identifier}} END -->",
			},
			templates: [
				{
					id: "component",
					scope: "workspace",
					type: "ts",
					source: "templates/component.ts.hbs",
					output: "src/component.ts",
				},
				{
					id: "untyped",
					scope: "workspace",
					source: "templates/untyped.txt.hbs",
					output: "src/untyped.txt",
				},
			],
		},
	});
	assert.equal(valid.success, true, JSON.stringify(valid, null, 2));
	if (valid.success) {
		assert.equal(valid.plugin.manifest.templates?.[0]?.type, "ts");
		assert.equal(valid.plugin.manifest.templates?.[1]?.type, undefined);
		assert.deepEqual(valid.plugin.manifest.customIdentifierStart, {
			default: "# Custom {{Identifier}} START",
			ts: "// Custom {{Identifier}} START",
			html: "<!-- Custom {{Identifier}} START -->",
		});
	}

	// Reject reserved "default" as template type.
	const reservedType = parsePluginPackageJson({
		name: "firewake-plugin-regions",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "regions",
			kind: "integration",
			displayName: "Regions",
			templates: [
				{
					id: "bad",
					scope: "workspace",
					type: "default",
					source: "templates/a.hbs",
					output: "src/a.ts",
				},
			],
		},
	});
	assert.equal(reservedType.success, false);

	// Reject missing or duplicate {{Identifier}} placeholder and multiline values.
	for (const badPattern of [
		"// Custom START",
		"// Custom {{Identifier}} {{Identifier}} START",
		"// Custom {{Identifier}} START\nsecond line",
		"{{Identifier}}",
		"   ",
	]) {
		const res = parsePluginPackageJson({
			name: "firewake-plugin-regions",
			version: "0.1.0",
			firewake: {
				pluginVersion: 1,
				id: "regions",
				kind: "integration",
				displayName: "Regions",
				customIdentifierStart: badPattern,
			},
		});
		assert.equal(res.success, false, `Expected rejection for ${badPattern}`);
	}

	// Reject ambiguous start/end pairs (identical or overlapping).
	for (const [start, end] of [
		["// Custom {{Identifier}}", "// Custom {{Identifier}}"],
		["START_{{Identifier}}", "{{Identifier}}_END"],
		["// {{Identifier}}", "// {{Identifier}}END"],
	]) {
		const ambiguous = parsePluginPackageJson({
			name: "firewake-plugin-regions",
			version: "0.1.0",
			firewake: {
				pluginVersion: 1,
				id: "regions",
				kind: "integration",
				displayName: "Regions",
				customIdentifierStart: start,
				customIdentifierEnd: end,
			},
		});
		assert.equal(
			ambiguous.success,
			false,
			`Expected ambiguity rejection for ${start} / ${end}`,
		);
	}

	// Reject config fields colliding with customIdentifierStart / customIdentifierEnd.
	const reservedField = parsePluginPackageJson({
		name: "firewake-plugin-regions",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "regions",
			kind: "integration",
			displayName: "Regions",
			config: {
				fields: [
					{
						key: "customIdentifierStart",
						type: "string",
						label: "Invalid",
					},
				],
			},
		},
	});
	assert.equal(reservedField.success, false);
});

test("resolveCustomIdentifiers enforces precedence: YAML-type > YAML-default > Plugin-type > Plugin-default > Built-in", () => {
	// 1. Built-in default when nothing is configured
	assert.deepEqual(resolveCustomIdentifiers({ templateType: "ts" }), {
		start: DEFAULT_CUSTOM_IDENTIFIER_START,
		end: DEFAULT_CUSTOM_IDENTIFIER_END,
		startSource: "builtin-default",
		endSource: "builtin-default",
	});

	// 2. Plugin default scalar & plugin type override
	const pluginMap = {
		default: "// PluginDefault {{Identifier}} START",
		ts: "// PluginTS {{Identifier}} START",
	};
	assert.deepEqual(
		resolveCustomIdentifiers({
			templateType: "ts",
			pluginStart: pluginMap,
			pluginEnd: "// PluginEnd {{Identifier}} END",
		}),
		{
			start: "// PluginTS {{Identifier}} START",
			end: "// PluginEnd {{Identifier}} END",
			startSource: "plugin-type",
			endSource: "plugin-default",
		},
	);

	// Untyped templates ignore type-specific entries and use only defaults.
	assert.deepEqual(
		resolveCustomIdentifiers({
			templateType: undefined,
			pluginStart: pluginMap,
			workspaceStart: { ts: "// YamlTS {{Identifier}} START" },
		}),
		{
			start: "// PluginDefault {{Identifier}} START",
			end: DEFAULT_CUSTOM_IDENTIFIER_END,
			startSource: "plugin-default",
			endSource: "builtin-default",
		},
	);

	// 3. YAML default beats plugin type; YAML type beats YAML default.
	assert.deepEqual(
		resolveCustomIdentifiers({
			templateType: "ts",
			pluginStart: pluginMap,
			workspaceStart: "// YamlScalar {{Identifier}} START",
		}),
		{
			start: "// YamlScalar {{Identifier}} START",
			end: DEFAULT_CUSTOM_IDENTIFIER_END,
			startSource: "workspace-default",
			endSource: "builtin-default",
		},
	);
	assert.deepEqual(
		resolveCustomIdentifiers({
			templateType: "ts",
			pluginStart: pluginMap,
			workspaceStart: {
				default: "// YamlDefault {{Identifier}} START",
				ts: "// YamlTS {{Identifier}} START",
			},
			workspaceEnd: {
				html: "<!-- YamlHTML {{Identifier}} END -->",
			},
			pluginEnd: {
				ts: "// PluginTS {{Identifier}} END",
			},
		}),
		{
			start: "// YamlTS {{Identifier}} START",
			end: "// PluginTS {{Identifier}} END",
			startSource: "workspace-type",
			endSource: "plugin-type",
		},
	);
});

test("renderTemplateString renders {{#customRegion}} without HTML escaping and preserves indentation and CRLF", () => {
	const context = {
		workspace: { name: "app", schemaVersion: 1, type: null, plugins: {} },
		entities: [],
	};

	const htmlTemplate =
		'<div>\n\t{{#customRegion "Header"}}\n\t<h1>Hello</h1>\n\t{{/customRegion}}\n</div>\n';
	const htmlRendered = renderTemplateString(htmlTemplate, context, {
		customIdentifiers: {
			start: "<!-- Custom {{Identifier}} START -->",
			end: "<!-- Custom {{Identifier}} END -->",
		},
	});
	assert.equal(htmlRendered.success, true);
	if (htmlRendered.success) {
		assert.equal(
			htmlRendered.output,
			"<div>\n\t<!-- Custom Header START -->\n\t<h1>Hello</h1>\n\t<!-- Custom Header END -->\n</div>\n",
		);
	}

	const emptyIndented =
		'export interface User {\r\n\t{{#customRegion "Fields"}}\r\n\t{{/customRegion}}\r\n}\r\n';
	const emptyRendered = renderTemplateString(emptyIndented, context, {
		customIdentifiers: {
			start: "// Custom {{Identifier}} START",
			end: "// Custom {{Identifier}} END",
		},
	});
	assert.equal(emptyRendered.success, true);
	if (emptyRendered.success) {
		assert.equal(
			emptyRendered.output,
			"export interface User {\r\n\t// Custom Fields START\r\n\t// Custom Fields END\r\n}\r\n",
		);
	}

	const invalidId = renderTemplateString(
		'{{#customRegion "Bad Id With Spaces"}}\n{{/customRegion}}\n',
		context,
	);
	assert.equal(invalidId.success, false);
	if (!invalidId.success) {
		assert.equal(invalidId.issues[0]?.code, "TEMPLATE_RENDER_ERROR");
	}

	const inlineRendered = renderTemplateString(
		'{{customRegion "Notes"}}\n',
		context,
		{
			customIdentifiers: {
				start: "// Custom {{Identifier}} START",
				end: "// Custom {{Identifier}} END",
			},
		},
	);
	assert.equal(inlineRendered.success, true);
	if (inlineRendered.success) {
		assert.equal(
			inlineRendered.output,
			"// Custom Notes START\n// Custom Notes END\n",
		);
	}

	const indentedInline = renderTemplateString(
		'export function f() {\n\t{{customRegion "Notes"}}\n}\n',
		context,
		{
			customIdentifiers: {
				start: "// Custom {{Identifier}} START",
				end: "// Custom {{Identifier}} END",
			},
		},
	);
	assert.equal(indentedInline.success, true);
	if (indentedInline.success) {
		assert.equal(
			indentedInline.output,
			"export function f() {\n\t// Custom Notes START\n\t// Custom Notes END\n}\n",
		);
	}

	const rejectedIndent = renderTemplateString(
		'{{#customRegion "Fields" indent="\t"}}\n{{/customRegion}}\n',
		context,
	);
	assert.equal(rejectedIndent.success, false);
	if (!rejectedIndent.success) {
		assert.equal(rejectedIndent.issues[0]?.code, "TEMPLATE_RENDER_ERROR");
	}
});
