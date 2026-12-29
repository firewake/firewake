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
import { isValidHexColor as isValidHexColorFromConstants } from "../dist/constants.mjs";
import {
	checkPlugin,
	createPluginScaffold,
	formatCommandForDisplay,
	isValidHexColor,
	PLUGIN_VERSION,
	parsePluginPackageJson,
	renderPluginCommands,
	resolveNewCommands,
} from "../dist/index.mjs";

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-sdk-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

test("parsePluginPackageJson validates project-type (with commands.new) and integration plugins and tolerates unknown keys", () => {
	const result = parsePluginPackageJson({
		name: "@firewake/plugin-nextjs",
		version: "1.2.3",
		firewake: {
			pluginVersion: PLUGIN_VERSION,
			id: "nextjs",
			kind: "project-type",
			displayName: "Next.js",
			description: "Next.js App Router",
			commands: {
				new: {
					default: [["npx", "--yes", "create-next-app@15", "{{projectName}}"]],
					pnpm: [["pnpm", "create", "next-app@15", "{{projectName}}"]],
				},
			},
			futureField: { allowed: true },
		},
	});

	assert.equal(result.success, true);
	if (result.success) {
		assert.equal(result.plugin.packageName, "@firewake/plugin-nextjs");
		assert.equal(result.plugin.version, "1.2.3");
		assert.equal(result.plugin.manifest.id, "nextjs");
		assert.equal(result.plugin.manifest.kind, "project-type");
	}

	const integration = parsePluginPackageJson({
		name: "firewake-plugin-supabase",
		version: "0.1.0",
		firewake: {
			pluginVersion: 1,
			id: "supabase",
			kind: "integration",
			displayName: "Supabase",
		},
	});
	assert.equal(integration.success, true);
});

test("parsePluginPackageJson rejects missing block, missing project-type commands, invalid id, and newer pluginVersion", () => {
	const missing = parsePluginPackageJson({ name: "foo", version: "1.0.0" });
	assert.equal(missing.success, false);
	if (!missing.success) {
		assert.equal(missing.issues[0]?.code, "PLUGIN_INVALID");
	}

	const missingCommands = parsePluginPackageJson({
		name: "foo",
		version: "1.0.0",
		firewake: {
			pluginVersion: 1,
			id: "foo",
			kind: "project-type",
			displayName: "Foo",
		},
	});
	assert.equal(missingCommands.success, false);
	if (!missingCommands.success) {
		assert.equal(missingCommands.issues[0]?.code, "PLUGIN_INVALID");
	}

	const incompatible = parsePluginPackageJson({
		name: "foo",
		version: "1.0.0",
		firewake: {
			pluginVersion: PLUGIN_VERSION + 1,
			id: "foo",
			kind: "integration",
			displayName: "Foo",
		},
	});
	assert.equal(incompatible.success, false);
	if (!incompatible.success) {
		assert.equal(incompatible.issues[0]?.code, "PLUGIN_INCOMPATIBLE");
	}

	const badKind = parsePluginPackageJson({
		name: "foo",
		version: "1.0.0",
		firewake: {
			pluginVersion: 1,
			id: "Bad_Id",
			kind: "unknown",
			displayName: "Foo",
		},
	});
	assert.equal(badKind.success, false);
	if (!badKind.success) {
		assert.ok(badKind.issues.every((issue) => issue.code === "PLUGIN_INVALID"));
	}
});

test("resolveNewCommands prefers package-manager override and renderPluginCommands substitutes safely without shell parsing", () => {
	const manifest = {
		pluginVersion: 1,
		id: "demo",
		kind: "project-type",
		displayName: "Demo",
		commands: {
			new: {
				default: [
					["node", "script.mjs", "{{projectName}}", "{{projectDir}}", "--npm"],
				],
				pnpm: [
					[
						"node",
						"script.mjs",
						"{{project-name}}",
						"{{project-dir}}",
						"{{packageManager}}",
					],
				],
			},
		},
	};

	const pnpmSpecs = resolveNewCommands(manifest, "pnpm");
	assert.ok(pnpmSpecs);
	const rendered = renderPluginCommands(pnpmSpecs, {
		projectName: "my-app",
		projectDir: "C:\\Users\\My User\\my-app",
		packageManager: "pnpm",
	});

	assert.equal(rendered.success, true);
	if (rendered.success) {
		assert.equal(rendered.commands.length, 1);
		assert.deepEqual(rendered.commands[0]?.argv, [
			"node",
			"script.mjs",
			"my-app",
			"C:\\Users\\My User\\my-app",
			"pnpm",
		]);
		assert.match(
			formatCommandForDisplay(rendered.commands[0]?.argv ?? []),
			/"C:\\\\Users\\\\My User\\\\my-app"/,
		);
	}

	// Injection attempts stay inside a single argument element.
	const injection = renderPluginCommands(
		[["echo", "{{projectName}}", "--ok"]],
		{
			projectName: 'evil" --injected\nrm -rf / ; $(whoami)',
			projectDir: "/tmp/evil",
			packageManager: "npm",
		},
	);
	assert.equal(injection.success, true);
	if (injection.success) {
		assert.deepEqual(injection.commands[0]?.argv, [
			"echo",
			'evil" --injected\nrm -rf / ; $(whoami)',
			"--ok",
		]);
	}

	// Unknown placeholder fails strictly.
	const unknown = renderPluginCommands([["echo", "{{doesNotExist}}"]], {
		projectName: "my-app",
		projectDir: "/tmp/my-app",
		packageManager: "npm",
	});
	assert.equal(unknown.success, false);
	if (!unknown.success) {
		assert.equal(unknown.issues[0]?.code, "TEMPLATE_RENDER_ERROR");
	}
});

test("createPluginScaffold produces valid packages and checkPlugin supports symlinked directories", async (t) => {
	const base = tempDir(t);
	const typeDir = join(base, "plugin-astro");
	const createdType = await createPluginScaffold(typeDir, {
		name: "firewake-plugin-astro",
		kind: "project-type",
	});
	assert.equal(createdType.success, true);

	const checkedType = await checkPlugin(typeDir);
	assert.equal(
		checkedType.success,
		true,
		JSON.stringify(checkedType.issues, null, 2),
	);
	assert.deepEqual(checkedType.checkedVariants, ["new.default"]);

	const linkedDir = join(base, "plugin-astro-link");
	symlinkSync(
		typeDir,
		linkedDir,
		process.platform === "win32" ? "junction" : "dir",
	);
	const checkedLinked = await checkPlugin(linkedDir);
	assert.equal(checkedLinked.success, true);

	const integrationDir = join(base, "plugin-stripe");
	const createdIntegration = await createPluginScaffold(integrationDir, {
		name: "firewake-plugin-stripe",
		kind: "integration",
	});
	assert.equal(createdIntegration.success, true);

	const checkedIntegration = await checkPlugin(integrationDir);
	assert.equal(checkedIntegration.success, true);
});

test("checkPlugin catches unknown placeholders and missing project-type commands", async (t) => {
	const dir = tempDir(t);
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		join(dir, "package.json"),
		JSON.stringify(
			{
				name: "firewake-plugin-broken",
				version: "0.1.0",
				firewake: {
					pluginVersion: 1,
					id: "broken",
					kind: "project-type",
					displayName: "Broken",
					commands: {
						new: {
							default: [["echo", "{{unknownVar}}"]],
						},
					},
				},
			},
			null,
			2,
		),
	);

	const result = await checkPlugin(dir);
	assert.equal(result.success, false);
	assert.ok(
		result.issues.some((issue) => issue.code === "TEMPLATE_RENDER_ERROR"),
	);
});

test("isValidHexColor accepts #RRGGBB and #RRGGBBAA values", () => {
	assert.equal(isValidHexColor, isValidHexColorFromConstants);
	assert.equal(isValidHexColor("#e25822"), true);
	assert.equal(isValidHexColor("#ffffffaa"), true);
	assert.equal(isValidHexColor("e25822"), false);
	assert.equal(isValidHexColor("#fff"), false);
});
