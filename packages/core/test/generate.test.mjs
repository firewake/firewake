import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
	addPlugin,
	applyGenerationPlan,
	clearWorkspacePluginImageAsset,
	createModel,
	createWorkspace,
	generateWorkspace,
	loadWorkspace,
	planGeneration,
	readWorkspacePluginImagePreviews,
	readWorkspaceSnapshot,
	saveWorkspacePluginImageAsset,
	updateWorkspacePluginConfig,
	upsertModelAttribute,
	upsertModelRelation,
} from "../dist/index.mjs";
import { startMockRegistry } from "./mock-registry.mjs";

const nextjsPluginDir = fileURLToPath(
	new URL("../../../plugins/nextjs", import.meta.url),
);

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-core-generate-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

function loadNextjsPluginFixture() {
	const manifest = JSON.parse(
		readFileSync(join(nextjsPluginDir, "package.json"), "utf8"),
	);
	const files = {
		"assets/default-logo.svg": readFileSync(
			join(nextjsPluginDir, "assets", "default-logo.svg"),
			"utf8",
		),
		"assets/default-favicon.svg": readFileSync(
			join(nextjsPluginDir, "assets", "default-favicon.svg"),
			"utf8",
		),
		"templates/globals.css.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "globals.css.hbs"),
			"utf8",
		),
		"templates/layout.tsx.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "layout.tsx.hbs"),
			"utf8",
		),
		"templates/page.tsx.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "page.tsx.hbs"),
			"utf8",
		),
		"templates/entity.ts.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "entity.ts.hbs"),
			"utf8",
		),
		"templates/index.ts.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "index.ts.hbs"),
			"utf8",
		),
	};
	return { manifest, files };
}

test("generateWorkspace renders workspace and entity templates from project-type and integration plugins", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);
	await registry.publish(
		{
			name: "firewake-plugin-docs",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "docs",
				kind: "integration",
				displayName: "Docs",
				templates: [
					{
						id: "summary",
						scope: "workspace",
						source: "templates/summary.md.hbs",
						output: "docs/MODELS.md",
					},
				],
			},
		},
		{
			"templates/summary.md.hbs":
				"# {{workspace.name}}\n{{#each entities}}- {{pascalCase name}}\n{{/each}}",
		},
	);

	const created = await createWorkspace({
		name: "gen-demo",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	const root = join(base, "gen-demo");

	// With 0 models: workspace-scoped templates + default brand assets run.
	const initial = await generateWorkspace({ rootDirectory: root });
	assert.equal(initial.success, true, JSON.stringify(initial, null, 2));
	if (initial.success) {
		assert.deepEqual(
			initial.files.map((file) => file.relativePath),
			[
				"public/brand/logo.svg",
				"src/app/icon.svg",
				"src/app/globals.css",
				"src/app/layout.tsx",
				"src/app/page.tsx",
				"src/models/index.ts",
			],
		);
		assert.equal(initial.files[0]?.existedBefore, false);
		assert.equal(initial.files[1]?.existedBefore, false);
	}
	assert.match(
		readFileSync(join(root, "src/app/layout.tsx"), "utf8"),
		/const APP_TITLE = "gen-demo";/,
	);
	assert.doesNotMatch(
		readFileSync(join(root, "src/app/layout.tsx"), "utf8"),
		/description:/,
	);
	assert.match(
		readFileSync(join(root, "src/models/index.ts"), "utf8"),
		/export \{\};/,
	);

	// Add integration plugin and two related models (including duplicate target & self-relation).
	const added = await addPlugin({
		rootDirectory: root,
		spec: "firewake-plugin-docs",
		registry: registry.url,
	});
	assert.equal(added.success, true);

	const createdUser = await createModel({
		rootDirectory: root,
		name: "user",
		description: "Account",
	});
	assert.equal(createdUser.success, true);

	const createdPost = await createModel({
		rootDirectory: root,
		name: "blog-post",
		description: "Published article",
	});
	assert.equal(createdPost.success, true);
	let postRevision = createdPost.success ? createdPost.model.revision : "";

	const statusAttr = await upsertModelAttribute({
		rootDirectory: root,
		name: "blog-post",
		attributeName: "status",
		attribute: {
			type: "enum",
			values: ["draft", "live"],
			required: true,
		},
		revision: postRevision,
	});
	assert.equal(statusAttr.success, true);
	postRevision = statusAttr.success ? statusAttr.model.revision : "";

	const metaAttr = await upsertModelAttribute({
		rootDirectory: root,
		name: "blog-post",
		attributeName: "meta_data",
		attribute: { type: "json" },
		revision: postRevision,
	});
	assert.equal(metaAttr.success, true);
	postRevision = metaAttr.success ? metaAttr.model.revision : "";

	const authorRel = await upsertModelRelation({
		rootDirectory: root,
		name: "blog-post",
		relationName: "author",
		relation: { type: "many-to-one", target: "user", required: true },
		revision: postRevision,
	});
	assert.equal(authorRel.success, true);
	postRevision = authorRel.success ? authorRel.model.revision : "";

	const reviewerRel = await upsertModelRelation({
		rootDirectory: root,
		name: "blog-post",
		relationName: "reviewer",
		relation: { type: "many-to-one", target: "user" },
		revision: postRevision,
	});
	assert.equal(reviewerRel.success, true);
	postRevision = reviewerRel.success ? reviewerRel.model.revision : "";

	const parentRel = await upsertModelRelation({
		rootDirectory: root,
		name: "blog-post",
		relationName: "parent",
		relation: { type: "many-to-one", target: "blog-post" },
		revision: postRevision,
	});
	assert.equal(parentRel.success, true);

	const generated = await generateWorkspace({ rootDirectory: root });
	assert.equal(generated.success, true, JSON.stringify(generated, null, 2));
	if (generated.success) {
		assert.equal(generated.pluginCount, 2);
		assert.equal(generated.modelCount, 2);
		assert.deepEqual(
			generated.files.map((file) => file.relativePath),
			[
				"public/brand/logo.svg",
				"src/app/icon.svg",
				"src/app/globals.css",
				"src/app/layout.tsx",
				"src/app/page.tsx",
				"src/models/blog-post.ts",
				"src/models/user.ts",
				"src/models/index.ts",
				"docs/MODELS.md",
			],
		);
		const indexFile = generated.files.find(
			(file) => file.relativePath === "src/models/index.ts",
		);
		assert.equal(indexFile?.existedBefore, true);
	}

	const blogPostTs = readFileSync(
		join(root, "src/models/blog-post.ts"),
		"utf8",
	);
	// Deduplicated User import, no self-import for blog-post.
	assert.equal(
		(blogPostTs.match(/import type \{ User \} from "\.\/user";/g) ?? []).length,
		1,
	);
	assert.doesNotMatch(blogPostTs, /from "\.\/blog-post"/);
	assert.match(blogPostTs, /export interface BlogPost \{/);
	assert.match(blogPostTs, /status: "draft" \| "live";/);
	assert.match(blogPostTs, /metaData\?: Record<string, unknown>;/);
	assert.match(blogPostTs, /author: User;/);
	assert.match(blogPostTs, /reviewer\?: User;/);
	assert.match(blogPostTs, /parent\?: BlogPost;/);

	const indexTs = readFileSync(join(root, "src/models/index.ts"), "utf8");
	assert.match(indexTs, /export type \{ BlogPost \} from "\.\/blog-post";/);
	assert.match(indexTs, /export type \{ User \} from "\.\/user";/);

	const summaryMd = readFileSync(join(root, "docs/MODELS.md"), "utf8");
	assert.equal(summaryMd, "# gen-demo\n- BlogPost\n- User\n");
});

test("planGeneration blocks path traversal, firewake/ writes, and target collisions before writing", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-bad-paths",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "bad-paths",
				kind: "integration",
				displayName: "Bad Paths",
				templates: [
					{
						id: "escape",
						scope: "workspace",
						source: "templates/a.hbs",
						output: "../escaped.txt",
					},
					{
						id: "reserved",
						scope: "workspace",
						source: "templates/a.hbs",
						output: "firewake/firewake.yaml",
					},
				],
			},
		},
		{ "templates/a.hbs": "content" },
	);

	const created = await createWorkspace({
		name: "guard-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "guard-demo");

	const added = await addPlugin({
		rootDirectory: root,
		spec: "firewake-plugin-bad-paths",
		registry: registry.url,
	});
	assert.equal(added.success, true);

	const result = await generateWorkspace({ rootDirectory: root });
	assert.equal(result.success, false);
	if (!result.success) {
		assert.equal(result.issues.length, 2);
		assert.ok(
			result.issues.every((issue) => issue.code === "INVALID_OUTPUT_PATH"),
		);
	}
	assert.equal(existsSync(join(base, "escaped.txt")), false);

	// Collision check in a separate workspace
	await registry.publish(
		{
			name: "firewake-plugin-conflict",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "conflict",
				kind: "integration",
				displayName: "Conflict",
				templates: [
					{
						id: "first",
						scope: "workspace",
						source: "templates/a.hbs",
						output: "src/Output.ts",
					},
					{
						id: "second",
						scope: "workspace",
						source: "templates/a.hbs",
						output: "src/output.ts",
					},
				],
			},
		},
		{ "templates/a.hbs": "export const x = 1;\n" },
	);

	const conflictWs = await createWorkspace({
		name: "conflict-demo",
		parentDirectory: base,
	});
	assert.equal(conflictWs.success, true);
	const conflictRoot = join(base, "conflict-demo");
	assert.equal(
		(
			await addPlugin({
				rootDirectory: conflictRoot,
				spec: "firewake-plugin-conflict",
				registry: registry.url,
			})
		).success,
		true,
	);

	const conflictResult = await generateWorkspace({
		rootDirectory: conflictRoot,
	});
	assert.equal(conflictResult.success, false);
	if (!conflictResult.success) {
		assert.equal(conflictResult.issues[0]?.code, "GENERATION_PATH_CONFLICT");
	}
	assert.equal(existsSync(join(conflictRoot, "src/Output.ts")), false);
	assert.equal(existsSync(join(conflictRoot, "src/output.ts")), false);
});

test("planGeneration reports PLUGIN_NOT_INSTALLED when node_modules is missing", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);

	const created = await createWorkspace({
		name: "uninstalled-demo",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true);
	const root = join(base, "uninstalled-demo");
	rmSync(join(root, "firewake", "node_modules"), {
		force: true,
		recursive: true,
	});

	const plan = await planGeneration({ rootDirectory: root });
	assert.equal(plan.success, false);
	if (!plan.success) {
		assert.equal(plan.issues[0]?.code, "PLUGIN_NOT_INSTALLED");
	}
});

test("planGeneration and generateWorkspace respect selectedTemplates filter", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);

	const created = await createWorkspace({
		name: "selective-demo",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true);
	const root = join(base, "selective-demo");
	assert.equal(
		(await createModel({ rootDirectory: root, name: "order" })).success,
		true,
	);

	const onlyIndex = await generateWorkspace({
		rootDirectory: root,
		selectedTemplates: ["nextjs/entity-index"],
	});
	assert.equal(onlyIndex.success, true);
	if (onlyIndex.success) {
		assert.equal(onlyIndex.templates.length, 7);
		assert.deepEqual(
			onlyIndex.files.map((file) => file.relativePath),
			["src/models/index.ts"],
		);
	}
	assert.equal(existsSync(join(root, "src/models/index.ts")), true);
	assert.equal(existsSync(join(root, "src/models/order.ts")), false);
	assert.equal(existsSync(join(root, "src/app/layout.tsx")), false);
});

test("plugin config fields validate, patch firewake.yaml, and inject into layout.tsx generation", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);

	const created = await createWorkspace({
		name: "bakery",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	const root = join(base, "bakery");

	// Simulate an existing create-next-app layout.tsx that generate must overwrite directly.
	mkdirSync(join(root, "src", "app"), { recursive: true });
	writeFileSync(
		join(root, "src", "app", "layout.tsx"),
		'export const metadata = { title: "Create Next App" };\n',
	);

	// Preserve a top comment in firewake.yaml across plugin config patches.
	const yamlPath = join(root, "firewake", "firewake.yaml");
	writeFileSync(
		yamlPath,
		`# Workspace config\n${readFileSync(yamlPath, "utf8")}`,
	);

	const initialSnapshot = await readWorkspaceSnapshot(root);
	assert.equal(initialSnapshot.success, true);
	const initialRevision = initialSnapshot.success
		? initialSnapshot.revision
		: "";

	// Save title and description under plugins.nextjs.
	const saved = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: {
			title: "My Bakery",
			description: "Fresh sourdough daily",
		},
		revision: initialRevision,
	});
	assert.equal(saved.success, true, JSON.stringify(saved, null, 2));
	if (saved.success) {
		assert.deepEqual(saved.config.plugins, {
			nextjs: {
				title: "My Bakery",
				description: "Fresh sourdough daily",
			},
		});
	}
	assert.match(readFileSync(yamlPath, "utf8"), /^# Workspace config\n/);

	// Stale revision is rejected with WORKSPACE_CHANGED.
	const staleSave = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { title: "Stale" },
		revision: initialRevision,
	});
	assert.equal(staleSave.success, false);
	if (!staleSave.success) {
		assert.equal(staleSave.issues[0]?.code, "WORKSPACE_CHANGED");
	}

	// Unknown field key is rejected with INVALID_SCHEMA.
	const currentRevision = saved.success ? saved.revision : "";
	const unknownField = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { bogusKey: "nope" },
		revision: currentRevision,
	});
	assert.equal(unknownField.success, false);
	if (!unknownField.success) {
		assert.equal(unknownField.issues[0]?.code, "INVALID_SCHEMA");
	}

	// Unknown plugin id is rejected with PLUGIN_NOT_FOUND.
	const unknownPlugin = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nonexistent",
		values: { title: "nope" },
		revision: currentRevision,
	});
	assert.equal(unknownPlugin.success, false);
	if (!unknownPlugin.success) {
		assert.equal(unknownPlugin.issues[0]?.code, "PLUGIN_NOT_FOUND");
	}

	// Generate overwrites src/app/layout.tsx with configured title and description.
	const generated = await generateWorkspace({ rootDirectory: root });
	assert.equal(generated.success, true, JSON.stringify(generated, null, 2));
	if (generated.success) {
		const layoutFile = generated.files.find(
			(file) => file.relativePath === "src/app/layout.tsx",
		);
		assert.equal(layoutFile?.existedBefore, true);
	}
	const layoutTsx = readFileSync(join(root, "src/app/layout.tsx"), "utf8");
	assert.match(layoutTsx, /const APP_TITLE = "My Bakery";/);
	assert.match(layoutTsx, /export const metadata: Metadata = \{/);
	assert.match(layoutTsx, /title: APP_TITLE,/);
	assert.match(layoutTsx, /description: "Fresh sourdough daily",/);
	assert.match(layoutTsx, /import "\.\/globals\.css";/);
	assert.match(layoutTsx, /href="\/#models"/);
	assert.doesNotMatch(layoutTsx, /Generated with Firewake/);
	assert.match(
		layoutTsx,
		/\$\{geistSans\.variable\} \$\{geistMono\.variable\}/,
	);

	// Clearing all optional fields prunes plugins.nextjs and plugins cleanly from YAML.
	const cleared = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { title: "", description: "" },
		revision: currentRevision,
	});
	assert.equal(cleared.success, true, JSON.stringify(cleared, null, 2));
	if (cleared.success) {
		assert.equal(cleared.config.plugins, undefined);
	}
	assert.doesNotMatch(readFileSync(yamlPath, "utf8"), /^plugins:/m);

	// Clearing already-absent keys is a no-op (delete must not throw).
	const clearAgain = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { title: "  ", description: "" },
		revision: cleared.success ? cleared.revision : "",
	});
	assert.equal(clearAgain.success, true, JSON.stringify(clearAgain, null, 2));

	// Hand-edited unknown plugin keys load leniently (orphans never unload a workspace).
	const validYaml = readFileSync(yamlPath, "utf8");
	writeFileSync(yamlPath, `${validYaml}plugins:\n  other:\n    foo: bar\n`);
	const orphanLoaded = await loadWorkspace(root);
	assert.equal(
		orphanLoaded.success,
		true,
		JSON.stringify(orphanLoaded, null, 2),
	);
	if (orphanLoaded.success) {
		assert.deepEqual(orphanLoaded.workspace.config.plugins?.other, {
			foo: "bar",
		});
	}

	// When node_modules is absent (fresh clone before `firewake install`), configured plugins.* loads cleanly.
	writeFileSync(
		yamlPath,
		`${validYaml}plugins:\n  nextjs:\n    title: Cloned Bakery\n`,
	);
	rmSync(join(root, "firewake", "node_modules"), {
		force: true,
		recursive: true,
	});
	const clonedLoaded = await loadWorkspace(root);
	assert.equal(
		clonedLoaded.success,
		true,
		JSON.stringify(clonedLoaded, null, 2),
	);
});

test("brand assets use plugin defaults, overwrite on re-generate, and inject colors and logo URLs into CSS and homepage", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);

	const created = await createWorkspace({
		name: "brand-app",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	const root = join(base, "brand-app");

	// 1. Default generation without uploads copies plugin defaults and default Firewake colors.
	const defaultGen = await generateWorkspace({ rootDirectory: root });
	assert.equal(defaultGen.success, true, JSON.stringify(defaultGen, null, 2));
	assert.equal(existsSync(join(root, "public/brand/logo.svg")), true);
	assert.equal(existsSync(join(root, "src/app/icon.svg")), true);
	assert.match(
		readFileSync(join(root, "src/app/globals.css"), "utf8"),
		/--primary: #e25822;/,
	);
	assert.match(
		readFileSync(join(root, "src/app/globals.css"), "utf8"),
		/--primary-foreground: #ffffff;/,
	);
	assert.match(
		readFileSync(join(root, "src/app/page.tsx"), "utf8"),
		/const APP_LOGO_SRC = "\/brand\/logo\.svg";/,
	);
	assert.match(
		readFileSync(join(root, "src/app/layout.tsx"), "utf8"),
		/const APP_LOGO_SRC = "\/brand\/logo\.svg";/,
	);

	// Previews report plugin defaults before any upload.
	const defaultPreviews = await readWorkspacePluginImagePreviews(root);
	assert.equal(defaultPreviews.nextjs?.logo?.source, "default");
	assert.match(
		defaultPreviews.nextjs?.logo?.dataUrl ?? "",
		/^data:image\/svg\+xml;base64,/,
	);

	// 2. Invalid color is rejected, valid hex color updates globals.css.
	const snap1 = await readWorkspaceSnapshot(root);
	assert.equal(snap1.success, true);
	let revision = snap1.success ? snap1.revision : "";

	const badColor = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { primaryColor: "not-a-hex" },
		revision,
	});
	assert.equal(badColor.success, false);
	if (!badColor.success) {
		assert.equal(badColor.issues[0]?.code, "INVALID_SCHEMA");
	}

	const goodColor = await updateWorkspacePluginConfig({
		rootDirectory: root,
		pluginId: "nextjs",
		values: { primaryColor: "#2563EB", primaryForeground: "#F8FAFC" },
		revision,
	});
	assert.equal(goodColor.success, true, JSON.stringify(goodColor, null, 2));
	revision = goodColor.success ? goodColor.revision : "";

	// 3. Upload custom PNG logo -> saved under firewake/assets/nextjs/logo.png & copied to public/brand/logo.png.
	const pngV1 = Buffer.from([
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1,
	]);
	const uploaded = await saveWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		fileName: "my-logo.PNG",
		bytes: pngV1,
		revision,
	});
	assert.equal(uploaded.success, true, JSON.stringify(uploaded, null, 2));
	if (uploaded.success) {
		assert.equal(uploaded.assetPath, "firewake/assets/nextjs/logo.png");
		revision = uploaded.revision;
	}
	assert.equal(existsSync(join(root, "firewake/assets/nextjs/logo.png")), true);

	const customPreviews = await readWorkspacePluginImagePreviews(root);
	assert.equal(customPreviews.nextjs?.logo?.source, "custom");
	assert.match(
		customPreviews.nextjs?.logo?.dataUrl ?? "",
		/^data:image\/png;base64,/,
	);

	const customGen = await generateWorkspace({ rootDirectory: root });
	assert.equal(customGen.success, true, JSON.stringify(customGen, null, 2));
	assert.equal(existsSync(join(root, "public/brand/logo.png")), true);
	// Old default extension sibling is cleaned up on extension switch.
	assert.equal(existsSync(join(root, "public/brand/logo.svg")), false);
	assert.deepEqual(readFileSync(join(root, "public/brand/logo.png")), pngV1);
	assert.match(
		readFileSync(join(root, "src/app/page.tsx"), "utf8"),
		/const APP_LOGO_SRC = "\/brand\/logo\.png";/,
	);
	assert.match(
		readFileSync(join(root, "src/app/globals.css"), "utf8"),
		/--primary: #2563eb;/,
	);
	assert.match(
		readFileSync(join(root, "src/app/globals.css"), "utf8"),
		/--primary-foreground: #f8fafc;/,
	);

	// 4. Updating the SoT file and re-running generate overwrites the app output bytes.
	const pngV2 = Buffer.from([
		0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2,
	]);
	writeFileSync(join(root, "firewake/assets/nextjs/logo.png"), pngV2);
	const regen = await generateWorkspace({ rootDirectory: root });
	assert.equal(regen.success, true, JSON.stringify(regen, null, 2));
	if (regen.success) {
		const logoFile = regen.files.find(
			(file) => file.relativePath === "public/brand/logo.png",
		);
		assert.equal(logoFile?.existedBefore, true);
		assert.equal(logoFile?.kind, "asset");
	}
	assert.deepEqual(readFileSync(join(root, "public/brand/logo.png")), pngV2);

	// 5. Missing configured SoT file produces ASSET_NOT_FOUND in planGeneration.
	rmSync(join(root, "firewake/assets/nextjs/logo.png"));
	const missingPlan = await planGeneration({ rootDirectory: root });
	assert.equal(missingPlan.success, false);
	if (!missingPlan.success) {
		assert.ok(
			missingPlan.issues.some((issue) => issue.code === "ASSET_NOT_FOUND"),
		);
	}

	// 6. Clearing image config restores default asset on next generate.
	const clearedAsset = await clearWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		revision,
	});
	assert.equal(
		clearedAsset.success,
		true,
		JSON.stringify(clearedAsset, null, 2),
	);
	const restoredGen = await generateWorkspace({ rootDirectory: root });
	assert.equal(restoredGen.success, true, JSON.stringify(restoredGen, null, 2));
	assert.equal(existsSync(join(root, "public/brand/logo.svg")), true);
	assert.equal(existsSync(join(root, "public/brand/logo.png")), false);

	// 7. Hand-edited invalid color falls back to default and warns (no CSS injection).
	const yamlPath = join(root, "firewake/firewake.yaml");
	const yamlBefore = readFileSync(yamlPath, "utf8");
	writeFileSync(
		yamlPath,
		yamlBefore.includes("plugins:")
			? yamlBefore.replace(
					/primaryColor:.*$/m,
					'primaryColor: "red;} body{display:none}/*"',
				)
			: `${yamlBefore}plugins:\n  nextjs:\n    primaryColor: "red;} body{display:none}/*"\n`,
	);
	const poisoned = await generateWorkspace({ rootDirectory: root });
	assert.equal(poisoned.success, true, JSON.stringify(poisoned, null, 2));
	if (poisoned.success) {
		assert.ok(
			poisoned.warnings.some(
				(warning) => warning.code === "INVALID_PLUGIN_CONFIG",
			),
		);
	}
	const poisonedCss = readFileSync(join(root, "src/app/globals.css"), "utf8");
	assert.match(poisonedCss, /--primary: #e25822;/);
	assert.doesNotMatch(poisonedCss, /display:none/);

	// 8. Scaffold favicon.ico is cleaned when generating App Router icon.*.
	mkdirSync(join(root, "src/app"), { recursive: true });
	writeFileSync(join(root, "src/app/favicon.ico"), "stale-ico");
	const faviconGen = await generateWorkspace({ rootDirectory: root });
	assert.equal(faviconGen.success, true, JSON.stringify(faviconGen, null, 2));
	assert.equal(existsSync(join(root, "src/app/icon.svg")), true);
	assert.equal(existsSync(join(root, "src/app/favicon.ico")), false);
	if (faviconGen.success) {
		const iconAsset = faviconGen.files.find(
			(file) => file.relativePath === "src/app/icon.svg",
		);
		assert.ok(
			(iconAsset?.cleanupPaths ?? []).some((path) =>
				path.replaceAll("\\", "/").endsWith("src/app/favicon.ico"),
			),
		);
	}

	// 9. Path-escaping configured assets are rejected.
	writeFileSync(
		yamlPath,
		`${readFileSync(yamlPath, "utf8").replace(/^plugins:[\s\S]*$/m, "")}plugins:\n  nextjs:\n    logo: "../outside.png"\n`,
	);
	const escapePlan = await planGeneration({ rootDirectory: root });
	assert.equal(escapePlan.success, false);
	if (!escapePlan.success) {
		assert.ok(
			escapePlan.issues.some(
				(issue) =>
					issue.code === "INVALID_ASSET_SOURCE" ||
					issue.code === "INVALID_SCHEMA",
			),
		);
	}

	// 10. Rejected uploads: empty, oversized, and disallowed extension.
	const snapUpload = await readWorkspaceSnapshot(root);
	assert.equal(snapUpload.success, true);
	const uploadRevision = snapUpload.success ? snapUpload.revision : "";
	const emptyUpload = await saveWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		fileName: "empty.png",
		bytes: new Uint8Array(),
		revision: uploadRevision,
	});
	assert.equal(emptyUpload.success, false);

	const badExt = await saveWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		fileName: "evil.exe",
		bytes: new Uint8Array([1, 2, 3]),
		revision: uploadRevision,
	});
	assert.equal(badExt.success, false);

	const tooLarge = await saveWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		fileName: "huge.png",
		bytes: new Uint8Array(5 * 1024 * 1024 + 1),
		revision: uploadRevision,
	});
	assert.equal(tooLarge.success, false);

	// 11. Clear only deletes managed files for that field key under firewake/assets/<plugin>/.
	mkdirSync(join(root, "firewake/assets/nextjs"), { recursive: true });
	writeFileSync(join(root, "firewake/assets/nextjs/logo.svg"), "<svg/>");
	writeFileSync(join(root, "firewake/assets/nextjs/other.svg"), "<svg/>");
	writeFileSync(
		yamlPath,
		`schemaVersion: 1\nname: brand-app\ntype: "@firewake/plugin-nextjs"\nplugins:\n  nextjs:\n    logo: firewake/assets/nextjs/logo.svg\n`,
	);
	const clearSnap = await readWorkspaceSnapshot(root);
	assert.equal(clearSnap.success, true);
	const clearedLogo = await clearWorkspacePluginImageAsset({
		rootDirectory: root,
		pluginId: "nextjs",
		fieldKey: "logo",
		revision: clearSnap.success ? clearSnap.revision : "",
	});
	assert.equal(clearedLogo.success, true, JSON.stringify(clearedLogo, null, 2));
	assert.equal(
		existsSync(join(root, "firewake/assets/nextjs/logo.svg")),
		false,
	);
	assert.equal(
		existsSync(join(root, "firewake/assets/nextjs/other.svg")),
		true,
	);
});

test("regeneration preserves manual code inside Client Component StateManagement region across first adoption, model/template changes, reordered/new regions, empty bodies, and CRLF", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const clientComponentV1 = [
		'"use client";',
		'import { useState } from "react";',
		"",
		"export function ModelsPanel() {",
		'\t{{#customRegion "StateManagement"}}',
		'\tconst [query, setQuery] = useState("");',
		"\t{{/customRegion}}",
		"",
		"\tconst models = [{{#each entities}}{{json name}}{{#unless @last}}, {{/unless}}{{/each}}];",
		'\t{{#customRegion "Computed"}}',
		"\t{{/customRegion}}",
		"\treturn <div>{models.join(', ')} ({query})</div>;",
		"}",
		"",
	].join("\n");

	await registry.publish(
		{
			name: "firewake-plugin-ui",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "ui",
				kind: "integration",
				displayName: "UI",
				customIdentifierStart: {
					tsx: "// Custom {{Identifier}} START",
					html: "<!-- Custom {{Identifier}} START -->",
				},
				customIdentifierEnd: {
					tsx: "// Custom {{Identifier}} END",
					html: "<!-- Custom {{Identifier}} END -->",
				},
				templates: [
					{
						id: "models-panel",
						scope: "workspace",
						type: "tsx",
						source: "templates/models-panel.tsx.hbs",
						output: "src/components/models-panel.tsx",
					},
					{
						id: "banner-html",
						scope: "workspace",
						type: "html",
						source: "templates/banner.html.hbs",
						output: "public/banner.html",
					},
					{
						id: "plain-notes",
						scope: "workspace",
						source: "templates/notes.txt.hbs",
						output: "NOTES.txt",
					},
				],
			},
		},
		{
			"templates/models-panel.tsx.hbs": clientComponentV1,
			"templates/banner.html.hbs":
				'<section>\n{{#customRegion "Banner"}}\n<p>Default</p>\n{{/customRegion}}\n</section>\n',
			"templates/notes.txt.hbs":
				'{{#customRegion "Notes"}}\nInitial note\n{{/customRegion}}\n',
		},
	);

	const created = await createWorkspace({
		name: "regen-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "regen-demo");

	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-ui",
				registry: registry.url,
			})
		).success,
		true,
	);

	// 1. Existing markerless file is overwritten on first adoption and markers are inserted.
	mkdirSync(join(root, "src", "components"), { recursive: true });
	writeFileSync(
		join(root, "src/components/models-panel.tsx"),
		'export function ModelsPanel() { return "legacy markerless"; }\n',
	);

	const firstPlan = await planGeneration({ rootDirectory: root });
	assert.equal(firstPlan.success, true, JSON.stringify(firstPlan, null, 2));
	const firstGen = await generateWorkspace({ rootDirectory: root });
	assert.equal(firstGen.success, true, JSON.stringify(firstGen, null, 2));
	if (firstPlan.success && firstGen.success) {
		assert.equal(
			firstPlan.files[0]?.content,
			firstGen.files[0]?.content,
			"Preview and write must match on first adoption",
		);
		assert.deepEqual(firstGen.files[0]?.protectedRegions, [
			{
				id: "StateManagement",
				startMarker: "// Custom StateManagement START",
				endMarker: "// Custom StateManagement END",
				preserved: false,
			},
			{
				id: "Computed",
				startMarker: "// Custom Computed START",
				endMarker: "// Custom Computed END",
				preserved: false,
			},
		]);
	}

	const panelPath = join(root, "src/components/models-panel.tsx");
	const htmlPath = join(root, "public/banner.html");
	const notesPath = join(root, "NOTES.txt");

	assert.match(
		readFileSync(panelPath, "utf8"),
		/\/\/ Custom StateManagement START\n\tconst \[query, setQuery\] = useState\(""\);\n\t\/\/ Custom StateManagement END/,
	);
	assert.match(
		readFileSync(htmlPath, "utf8"),
		/<!-- Custom Banner START -->\n<p>Default<\/p>\n<!-- Custom Banner END -->/,
	);
	assert.match(
		readFileSync(notesPath, "utf8"),
		/# Custom Notes START\nInitial note\n# Custom Notes END/,
	);

	// 2. Edit inside StateManagement (with CRLF) and make Banner intentionally empty;
	// also make an edit outside markers that must NOT be preserved.
	const editedPanel = [
		'"use client";',
		"// MANUAL EDIT OUTSIDE MARKERS",
		'import { useState } from "react";',
		"",
		"export function ModelsPanel() {",
		"\t// Custom StateManagement START",
		'\tconst [query, setQuery] = useState("featured");\r',
		"\tconst [onlyActive, setOnlyActive] = useState(true);\r",
		"\t// Custom StateManagement END",
		"",
		"\t// Custom Computed START",
		"\tconst count = models.length;",
		"\t// Custom Computed END",
		"}",
		"",
	].join("\n");
	writeFileSync(panelPath, editedPanel, "utf8");
	writeFileSync(
		htmlPath,
		"<section>\n<!-- Custom Banner START -->\n<!-- Custom Banner END -->\n</section>\n",
		"utf8",
	);

	// Add an entity model so surrounding generated code changes.
	assert.equal(
		(await createModel({ rootDirectory: root, name: "invoice" })).success,
		true,
	);

	// Update installed template to reorder regions (Computed before StateManagement) and add a new region (Effects).
	const installedTemplatePath = join(
		root,
		"firewake/node_modules/firewake-plugin-ui/templates/models-panel.tsx.hbs",
	);
	writeFileSync(
		installedTemplatePath,
		[
			'"use client";',
			'import { useState } from "react";',
			"",
			"export function ModelsPanel() {",
			"\tconst models = [{{#each entities}}{{json name}}{{#unless @last}}, {{/unless}}{{/each}}];",
			'\t{{#customRegion "Computed"}}',
			"\t// default computed",
			"\t{{/customRegion}}",
			'\t{{#customRegion "StateManagement"}}',
			'\tconst [query, setQuery] = useState("");',
			"\t{{/customRegion}}",
			'\t{{#customRegion "Effects"}}',
			"\t// new default effects",
			"\t{{/customRegion}}",
			"\treturn <div>{models.join(', ')} ({query})</div>;",
			"}",
			"",
		].join("\n"),
		"utf8",
	);

	const regenPlan = await planGeneration({ rootDirectory: root });
	assert.equal(regenPlan.success, true, JSON.stringify(regenPlan, null, 2));
	const regenResult = await generateWorkspace({ rootDirectory: root });
	assert.equal(regenResult.success, true, JSON.stringify(regenResult, null, 2));

	if (regenPlan.success && regenResult.success) {
		const plannedPanel = regenPlan.files.find(
			(f) => f.relativePath === "src/components/models-panel.tsx",
		);
		const writtenPanel = regenResult.files.find(
			(f) => f.relativePath === "src/components/models-panel.tsx",
		);
		assert.equal(
			plannedPanel?.content,
			writtenPanel?.content,
			"Live preview and generated file content must match verbatim",
		);
		assert.deepEqual(writtenPanel?.protectedRegions, [
			{
				id: "Computed",
				startMarker: "// Custom Computed START",
				endMarker: "// Custom Computed END",
				preserved: true,
			},
			{
				id: "StateManagement",
				startMarker: "// Custom StateManagement START",
				endMarker: "// Custom StateManagement END",
				preserved: true,
			},
			{
				id: "Effects",
				startMarker: "// Custom Effects START",
				endMarker: "// Custom Effects END",
				preserved: false,
			},
		]);
	}

	const finalPanel = readFileSync(panelPath, "utf8");
	assert.doesNotMatch(finalPanel, /MANUAL EDIT OUTSIDE MARKERS/);
	assert.match(finalPanel, /const models = \["invoice"\];/);
	// CRLF lines inside StateManagement preserved verbatim!
	assert.ok(
		finalPanel.includes(
			'\t// Custom StateManagement START\n\tconst [query, setQuery] = useState("featured");\r\n\tconst [onlyActive, setOnlyActive] = useState(true);\r\n\t// Custom StateManagement END',
		),
	);
	// Reordered Computed comes before StateManagement and kept its manual body.
	assert.ok(
		finalPanel.indexOf("// Custom Computed START") <
			finalPanel.indexOf("// Custom StateManagement START"),
	);
	assert.ok(finalPanel.includes("\tconst count = models.length;\n"));
	// New region Effects received its template default.
	assert.ok(finalPanel.includes("\t// new default effects\n"));

	// Empty Banner region stays empty even though the template had <p>Default</p>.
	assert.equal(
		readFileSync(htmlPath, "utf8"),
		"<section>\n<!-- Custom Banner START -->\n<!-- Custom Banner END -->\n</section>\n",
	);
});

test("YAML customIdentifierStart/End overrides follow precedence and format switches apply only the active format", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-yaml-markers",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "markers",
				kind: "integration",
				displayName: "Markers",
				customIdentifierStart: {
					default: "# PluginDefault {{Identifier}} START",
					ts: "// PluginTS {{Identifier}} START",
				},
				customIdentifierEnd: {
					default: "# PluginDefault {{Identifier}} END",
					ts: "// PluginTS {{Identifier}} END",
				},
				templates: [
					{
						id: "typed-ts",
						scope: "workspace",
						type: "ts",
						source: "templates/a.ts.hbs",
						output: "src/a.ts",
					},
					{
						id: "typed-html",
						scope: "workspace",
						type: "html",
						source: "templates/b.html.hbs",
						output: "src/b.html",
					},
					{
						id: "untyped",
						scope: "workspace",
						source: "templates/c.txt.hbs",
						output: "src/c.txt",
					},
				],
			},
		},
		{
			"templates/a.ts.hbs":
				'{{#customRegion "Code"}}\nexport const a = 1;\n{{/customRegion}}\n',
			"templates/b.html.hbs":
				'{{#customRegion "Markup"}}\n<p>v1</p>\n{{/customRegion}}\n',
			"templates/c.txt.hbs":
				'{{#customRegion "Plain"}}\nplain\n{{/customRegion}}\n',
		},
	);

	const created = await createWorkspace({
		name: "yaml-markers-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "yaml-markers-demo");

	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-yaml-markers",
				registry: registry.url,
			})
		).success,
		true,
	);

	const yamlPath = join(root, "firewake/firewake.yaml");
	writeFileSync(
		yamlPath,
		[
			"schemaVersion: 1",
			"name: yaml-markers-demo",
			"plugins:",
			"  markers:",
			"    customIdentifierStart:",
			'      default: "# YamlDefault {{Identifier}} START"',
			'      html: "<!-- YamlHTML {{Identifier}} START -->"',
			"    customIdentifierEnd:",
			'      default: "# YamlDefault {{Identifier}} END"',
			'      html: "<!-- YamlHTML {{Identifier}} END -->"',
			"",
		].join("\n"),
	);

	const gen1 = await generateWorkspace({ rootDirectory: root });
	assert.equal(gen1.success, true, JSON.stringify(gen1, null, 2));
	// ts has no YAML type override -> YAML default wins over Plugin type!
	assert.match(
		readFileSync(join(root, "src/a.ts"), "utf8"),
		/# YamlDefault Code START/,
	);
	// html has YAML type override -> YAML type wins!
	assert.match(
		readFileSync(join(root, "src/b.html"), "utf8"),
		/<!-- YamlHTML Markup START -->/,
	);
	// untyped uses YAML default!
	assert.match(
		readFileSync(join(root, "src/c.txt"), "utf8"),
		/# YamlDefault Plain START/,
	);

	// Edit src/a.ts under the old format, then switch YAML format for ts.
	writeFileSync(
		join(root, "src/a.ts"),
		"# YamlDefault Code START\nexport const a = 42;\n# YamlDefault Code END\n",
	);
	writeFileSync(
		yamlPath,
		[
			"schemaVersion: 1",
			"name: yaml-markers-demo",
			"plugins:",
			"  markers:",
			'    customIdentifierStart: "// NewFormat {{Identifier}} BEGIN"',
			'    customIdentifierEnd: "// NewFormat {{Identifier}} FINISH"',
			"",
		].join("\n"),
	);

	// Without migrating markers, only the active format applies -> overwritten with new markers.
	const gen2 = await generateWorkspace({ rootDirectory: root });
	assert.equal(gen2.success, true, JSON.stringify(gen2, null, 2));
	assert.equal(
		readFileSync(join(root, "src/a.ts"), "utf8"),
		"// NewFormat Code BEGIN\nexport const a = 1;\n// NewFormat Code FINISH\n",
	);

	// Once user uses the active format, manual edits are preserved again.
	writeFileSync(
		join(root, "src/a.ts"),
		"// NewFormat Code BEGIN\nexport const a = 99;\n// NewFormat Code FINISH\n",
	);
	const gen3 = await generateWorkspace({ rootDirectory: root });
	assert.equal(gen3.success, true, JSON.stringify(gen3, null, 2));
	assert.equal(
		readFileSync(join(root, "src/a.ts"), "utf8"),
		"// NewFormat Code BEGIN\nexport const a = 99;\n// NewFormat Code FINISH\n",
	);
});

test("protected region errors and concurrent file modifications fail before writing any files", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-errors",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "errors",
				kind: "integration",
				displayName: "Errors",
				customIdentifierStart: "// Custom {{Identifier}} START",
				customIdentifierEnd: "// Custom {{Identifier}} END",
				templates: [
					{
						id: "first",
						scope: "workspace",
						type: "ts",
						source: "templates/first.ts.hbs",
						output: "src/first.ts",
					},
					{
						id: "second",
						scope: "workspace",
						type: "ts",
						source: "templates/second.ts.hbs",
						output: "src/second.ts",
					},
				],
			},
		},
		{
			"templates/first.ts.hbs":
				'export const first = "updated";\n{{#customRegion "Keep"}}\n{{/customRegion}}\n',
			"templates/second.ts.hbs":
				'{{#customRegion "Main"}}\nexport const second = 1;\n{{/customRegion}}\n',
		},
	);

	const created = await createWorkspace({
		name: "errors-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "errors-demo");
	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-errors",
				registry: registry.url,
			})
		).success,
		true,
	);

	// Initial clean generation
	assert.equal(
		(await generateWorkspace({ rootDirectory: root })).success,
		true,
	);
	const firstPath = join(root, "src/first.ts");
	const secondPath = join(root, "src/second.ts");

	// Put a marker in first.ts to verify it is NOT overwritten when second.ts fails.
	const untouchedFirst =
		'export const first = "untouched";\n// Custom Keep START\n// Custom Keep END\n';
	writeFileSync(firstPath, untouchedFirst);

	const badCases = [
		{
			name: "duplicate ID",
			content:
				"// Custom Main START\na\n// Custom Main END\n// Custom Main START\nb\n// Custom Main END\n",
			code: "PROTECTED_REGION_DUPLICATE",
		},
		{
			name: "nested regions",
			content:
				"// Custom Main START\n// Custom Inner START\n// Custom Inner END\n// Custom Main END\n",
			code: "PROTECTED_REGION_NESTED",
		},
		{
			name: "unclosed start",
			content: "// Custom Main START\nexport const second = 2;\n",
			code: "PROTECTED_REGION_MALFORMED",
		},
		{
			name: "unmatched end",
			content: "export const second = 2;\n// Custom Main END\n",
			code: "PROTECTED_REGION_MALFORMED",
		},
		{
			name: "mismatched end ID",
			content: "// Custom Main START\n// Custom Other END\n",
			code: "PROTECTED_REGION_MALFORMED",
		},
		{
			name: "removed region ID",
			content:
				"// Custom Main START\nexport const second = 2;\n// Custom Main END\n// Custom RemovedRegion START\nconst keepMe = true;\n// Custom RemovedRegion END\n",
			code: "PROTECTED_REGION_REMOVED",
		},
	];

	for (const badCase of badCases) {
		writeFileSync(secondPath, badCase.content);
		const res = await generateWorkspace({ rootDirectory: root });
		assert.equal(res.success, false, `Expected failure for ${badCase.name}`);
		if (!res.success) {
			assert.ok(
				res.issues.some((issue) => issue.code === badCase.code),
				`Expected ${badCase.code} for ${badCase.name}, got ${JSON.stringify(res.issues)}`,
			);
		}
		assert.equal(
			readFileSync(firstPath, "utf8"),
			untouchedFirst,
			`first.ts must stay untouched when second.ts fails (${badCase.name})`,
		);
		assert.equal(
			readFileSync(secondPath, "utf8"),
			badCase.content,
			`second.ts must stay untouched on error (${badCase.name})`,
		);
	}

	// Restore valid second.ts and test concurrent modification between plan and write.
	writeFileSync(
		secondPath,
		"// Custom Main START\nexport const second = 2;\n// Custom Main END\n",
	);
	const plan = await planGeneration({ rootDirectory: root });
	assert.equal(plan.success, true, JSON.stringify(plan, null, 2));

	// Simulate an external editor modifying second.ts after planning!
	const concurrentEdit =
		"// Custom Main START\nexport const second = 999;\n// Custom Main END\n";
	writeFileSync(secondPath, concurrentEdit);

	if (plan.success) {
		const applied = await applyGenerationPlan(plan);
		assert.equal(applied.success, false);
		if (!applied.success) {
			assert.equal(applied.issues[0]?.code, "TARGET_FILE_CHANGED");
		}
	}
	assert.equal(readFileSync(secondPath, "utf8"), concurrentEdit);
	assert.equal(readFileSync(firstPath, "utf8"), untouchedFirst);
});

test("Next.js entity regeneration preserves custom Imports and Fields when adding new attributes", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const nextjs = loadNextjsPluginFixture();
	await registry.publish(nextjs.manifest, nextjs.files);

	const created = await createWorkspace({
		name: "nextjs-regen",
		parentDirectory: base,
		type: "@firewake/plugin-nextjs",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true);
	const root = join(base, "nextjs-regen");

	const modelRes = await createModel({ rootDirectory: root, name: "customer" });
	assert.equal(modelRes.success, true);
	assert.equal(
		(await generateWorkspace({ rootDirectory: root })).success,
		true,
	);

	const customerTsPath = join(root, "src/models/customer.ts");
	const initialTs = readFileSync(customerTsPath, "utf8");
	assert.match(initialTs, /\/\/ Custom Imports START/);
	assert.match(initialTs, /\/\/ Custom Fields START/);

	writeFileSync(
		customerTsPath,
		initialTs
			.replace(
				/(\/\/ Custom Imports START\r?\n)(\/\/ Custom Imports END)/,
				'$1import type { CustomBadge } from "@/types";\n$2',
			)
			.replace(
				/(\t\/\/ Custom Fields START\r?\n)(\t\/\/ Custom Fields END)/,
				"$1\tbadge?: CustomBadge;\n$2",
			),
	);

	const rev = modelRes.success ? modelRes.model.revision : "";
	assert.equal(
		(
			await upsertModelAttribute({
				rootDirectory: root,
				name: "customer",
				attributeName: "email",
				attribute: { type: "string", required: true },
				revision: rev,
			})
		).success,
		true,
	);

	const regen = await generateWorkspace({ rootDirectory: root });
	assert.equal(regen.success, true, JSON.stringify(regen, null, 2));
	const updatedTs = readFileSync(customerTsPath, "utf8");
	assert.match(updatedTs, /email: string;/);
	assert.match(updatedTs, /import type \{ CustomBadge \} from "@\/types";/);
	assert.match(updatedTs, /\tbadge\?: CustomBadge;/);
});

test("invalid YAML marker config still loads the workspace and fails generation", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-invalid-markers",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "markers",
				kind: "integration",
				displayName: "Markers",
				customIdentifierStart: "// Custom {{Identifier}} START",
				customIdentifierEnd: "// Custom {{Identifier}} END",
				templates: [
					{
						id: "main",
						scope: "workspace",
						type: "ts",
						source: "templates/main.ts.hbs",
						output: "src/main.ts",
					},
				],
			},
		},
		{
			"templates/main.ts.hbs":
				'{{#customRegion "Main"}}\nexport const value = 1;\n{{/customRegion}}\n',
		},
	);

	const created = await createWorkspace({
		name: "invalid-markers-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "invalid-markers-demo");
	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-invalid-markers",
				registry: registry.url,
			})
		).success,
		true,
	);

	writeFileSync(
		join(root, "firewake/firewake.yaml"),
		[
			"schemaVersion: 1",
			"name: invalid-markers-demo",
			"plugins:",
			"  markers:",
			'    customIdentifierStart: "// Custom START"',
			'    customIdentifierEnd: "// Custom {{Identifier}} END"',
			"",
		].join("\n"),
	);

	const loaded = await loadWorkspace(root);
	assert.equal(loaded.success, true, JSON.stringify(loaded, null, 2));

	const generated = await generateWorkspace({ rootDirectory: root });
	assert.equal(generated.success, false);
	if (!generated.success) {
		assert.equal(generated.issues[0]?.code, "INVALID_CUSTOM_IDENTIFIER");
	}
	assert.equal(existsSync(join(root, "src/main.ts")), false);
});

test("ambiguous YAML start/end marker pairs fail generation after a successful workspace load", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-ambiguous-markers",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "markers",
				kind: "integration",
				displayName: "Markers",
				templates: [
					{
						id: "main",
						scope: "workspace",
						source: "templates/main.ts.hbs",
						output: "src/main.ts",
					},
				],
			},
		},
		{
			"templates/main.ts.hbs":
				'{{#customRegion "Main"}}\nexport const value = 1;\n{{/customRegion}}\n',
		},
	);

	const created = await createWorkspace({
		name: "ambiguous-markers-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "ambiguous-markers-demo");
	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-ambiguous-markers",
				registry: registry.url,
			})
		).success,
		true,
	);

	writeFileSync(
		join(root, "firewake/firewake.yaml"),
		[
			"schemaVersion: 1",
			"name: ambiguous-markers-demo",
			"plugins:",
			"  markers:",
			'    customIdentifierStart: "// Custom {{Identifier}}"',
			'    customIdentifierEnd: "// Custom {{Identifier}}"',
			"",
		].join("\n"),
	);

	const loaded = await loadWorkspace(root);
	assert.equal(loaded.success, true, JSON.stringify(loaded, null, 2));

	const generated = await generateWorkspace({ rootDirectory: root });
	assert.equal(generated.success, false);
	if (!generated.success) {
		assert.equal(generated.issues[0]?.code, "INVALID_CUSTOM_IDENTIFIER");
	}
	assert.equal(existsSync(join(root, "src/main.ts")), false);
});

test("generation refuses to rewrite a non-UTF-8 target file", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "firewake-plugin-utf8-target",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "utf8",
				kind: "integration",
				displayName: "UTF8",
				templates: [
					{
						id: "main",
						scope: "workspace",
						source: "templates/main.ts.hbs",
						output: "src/main.ts",
					},
				],
			},
		},
		{
			"templates/main.ts.hbs": "export const value = 1;\n",
		},
	);

	const created = await createWorkspace({
		name: "utf8-target-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);
	const root = join(base, "utf8-target-demo");
	assert.equal(
		(
			await addPlugin({
				rootDirectory: root,
				spec: "firewake-plugin-utf8-target",
				registry: registry.url,
			})
		).success,
		true,
	);

	mkdirSync(join(root, "src"), { recursive: true });
	const targetPath = join(root, "src/main.ts");
	const invalidBytes = Buffer.from([0xff, 0xfe, 0x00, 0x41]);
	writeFileSync(targetPath, invalidBytes);

	const generated = await generateWorkspace({ rootDirectory: root });
	assert.equal(generated.success, false);
	if (!generated.success) {
		assert.equal(generated.issues[0]?.code, "PROTECTED_REGION_READ_FAILED");
		assert.match(generated.issues[0]?.message ?? "", /not valid UTF-8/);
	}
	assert.deepEqual(readFileSync(targetPath), invalidBytes);
});
