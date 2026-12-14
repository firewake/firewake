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
	createModel,
	createWorkspace,
	generateWorkspace,
	loadWorkspace,
	planGeneration,
	readWorkspaceSnapshot,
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
		"templates/layout.tsx.hbs": readFileSync(
			join(nextjsPluginDir, "templates", "layout.tsx.hbs"),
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

	// With 0 models: only workspace-scoped templates run (layout + empty barrel).
	const initial = await generateWorkspace({ rootDirectory: root });
	assert.equal(initial.success, true, JSON.stringify(initial, null, 2));
	if (initial.success) {
		assert.deepEqual(
			initial.files.map((file) => file.relativePath),
			["src/app/layout.tsx", "src/models/index.ts"],
		);
		assert.equal(initial.files[0]?.existedBefore, false);
		assert.equal(initial.files[1]?.existedBefore, false);
	}
	assert.match(
		readFileSync(join(root, "src/app/layout.tsx"), "utf8"),
		/title: "gen-demo",/,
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
				"src/app/layout.tsx",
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
		assert.equal(onlyIndex.templates.length, 3);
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
	assert.match(layoutTsx, /export const metadata: Metadata = \{/);
	assert.match(layoutTsx, /title: "My Bakery",/);
	assert.match(layoutTsx, /description: "Fresh sourdough daily",/);
	assert.match(layoutTsx, /import "\.\/globals\.css";/);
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
