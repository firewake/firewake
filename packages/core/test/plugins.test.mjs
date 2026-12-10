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
import { lock } from "proper-lockfile";

import {
	addPlugin,
	createWorkspace,
	detectPackageManager,
	installPlugins,
	listPlugins,
	loadWorkspace,
	readWorkspaceSnapshot,
	removePlugin,
	resolvePluginSpec,
	runPluginCommands,
	updatePlugin,
	updateWorkspace,
	updateWorkspaceName,
} from "../dist/index.mjs";
import { startMockRegistry } from "./mock-registry.mjs";

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-core-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

function makePluginManifest({ name, version = "1.0.0", id, kind, commands }) {
	return {
		name,
		version,
		firewake: {
			pluginVersion: 1,
			id,
			kind,
			displayName: `Display ${id}`,
			description: `Description for ${id}`,
			...(commands !== undefined ? { commands } : {}),
		},
	};
}

test("resolvePluginSpec handles shorthands, npm specs, prototype keys, and rejects file:/git specs", () => {
	const shorthand = resolvePluginSpec("nextjs");
	assert.equal(shorthand.success, true);
	if (shorthand.success) {
		assert.equal(shorthand.resolved.packageName, "@firewake/plugin-nextjs");
		assert.equal(shorthand.resolved.shorthand, "nextjs");
	}

	const registry = resolvePluginSpec("@scope/my-plugin@^1.2.0");
	assert.equal(registry.success, true);
	if (registry.success) {
		assert.equal(registry.resolved.packageName, "@scope/my-plugin");
	}

	const proto = resolvePluginSpec("constructor");
	assert.equal(proto.success, true);
	if (proto.success) {
		assert.equal(proto.resolved.packageName, "constructor");
		assert.equal(proto.resolved.spec, "constructor");
	}

	assert.equal(resolvePluginSpec("   ").success, false);
	assert.equal(resolvePluginSpec("file:./my-plugin").success, false);
	assert.equal(
		resolvePluginSpec("git+https://github.com/org/repo.git").success,
		false,
	);
});

test("detectPackageManager uses override or falls back cleanly", async () => {
	assert.equal(await detectPackageManager("yarn"), "yarn");
	assert.equal(await detectPackageManager("pnpm"), "pnpm");
	assert.equal(await detectPackageManager("bun"), "bun");
	assert.equal(await detectPackageManager("npm"), "npm");
});

test("updateWorkspace preserves comments and validates against schema, and updateWorkspaceName wraps it", async (t) => {
	const dir = tempDir(t);
	const configDir = join(dir, "firewake");
	mkdirSync(configDir);
	const configPath = join(configDir, "firewake.yaml");
	writeFileSync(
		configPath,
		"# Keep this comment\nschemaVersion: 1\nname: old-name\n",
	);

	const snap = await readWorkspaceSnapshot(dir);
	assert.equal(snap.success, true);
	if (!snap.success) return;

	const renamed = await updateWorkspaceName({
		rootDirectory: dir,
		name: "new-name",
		revision: snap.revision,
	});
	assert.equal(renamed.success, true);
	if (!renamed.success) return;

	const content = readFileSync(configPath, "utf8");
	assert.ok(content.includes("# Keep this comment"));
	assert.ok(content.includes("name: new-name"));

	const invalidPatch = await updateWorkspace({
		rootDirectory: dir,
		patch: [{ path: ["unknownField"], value: 123 }],
		revision: renamed.revision,
	});
	assert.equal(invalidPatch.success, false);
});

test("loadWorkspace checks PLUGIN_NOT_DECLARED safely including Object.prototype keys", async (t) => {
	const dir = tempDir(t);
	const configDir = join(dir, "firewake");
	mkdirSync(configDir);
	writeFileSync(
		join(configDir, "firewake.yaml"),
		'schemaVersion: 1\nname: my-app\ntype: "constructor"\n',
	);
	writeFileSync(
		join(configDir, "package.json"),
		JSON.stringify({ private: true, dependencies: {} }),
	);

	const protoMissing = await loadWorkspace(dir);
	assert.equal(protoMissing.success, false);
	if (!protoMissing.success) {
		assert.equal(protoMissing.issues[0]?.code, "PLUGIN_NOT_DECLARED");
	}

	writeFileSync(
		join(configDir, "firewake.yaml"),
		'schemaVersion: 1\nname: my-app\ntype: "@firewake/plugin-nextjs"\n',
	);
	writeFileSync(
		join(configDir, "package.json"),
		JSON.stringify({
			private: true,
			dependencies: { "@firewake/plugin-nextjs": "0.1.0" },
		}),
	);

	const valid = await loadWorkspace(dir);
	assert.equal(valid.success, true);
	if (valid.success) {
		assert.equal(valid.workspace.config.type, "@firewake/plugin-nextjs");
	}
});

test("createWorkspace validates manifest pre-install, runs scaffold, checks trust, protects raced dirs, and rolls back on failure", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		makePluginManifest({
			name: "thirdparty-fake-type",
			id: "fake-type",
			kind: "project-type",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"const fs=require('node:fs');fs.mkdirSync(process.argv[1]);fs.writeFileSync(process.argv[1]+'/hello.txt',process.argv[2])",
							"{{projectName}}",
							"{{packageManager}}",
						],
					],
				},
			},
		}),
	);

	// Untrusted without confirmTrust/trustAll -> fails cleanly before touching disk.
	const untrusted = await createWorkspace({
		name: "untrusted-app",
		parentDirectory: base,
		type: "thirdparty-fake-type",
		registry: registry.url,
		inheritStdio: false,
	});
	assert.equal(untrusted.success, false);
	if (!untrusted.success) {
		assert.equal(untrusted.issues[0]?.code, "PLUGIN_UNTRUSTED");
	}
	assert.equal(existsSync(join(base, "untrusted-app")), false);

	// confirmTrust throwing maps cleanly to PLUGIN_UNTRUSTED.
	const aborted = await createWorkspace({
		name: "aborted-app",
		parentDirectory: base,
		type: "thirdparty-fake-type",
		registry: registry.url,
		inheritStdio: false,
		confirmTrust: async () => {
			throw new Error("User force closed the prompt with SIGINT");
		},
	});
	assert.equal(aborted.success, false);
	if (!aborted.success) {
		assert.equal(aborted.issues[0]?.code, "PLUGIN_UNTRUSTED");
	}

	// Target directory created during confirmTrust is never overwritten or deleted.
	const racedDir = join(base, "raced-app");
	const raced = await createWorkspace({
		name: "raced-app",
		parentDirectory: base,
		type: "thirdparty-fake-type",
		registry: registry.url,
		inheritStdio: false,
		confirmTrust: async () => {
			mkdirSync(racedDir);
			writeFileSync(join(racedDir, "keep.txt"), "precious");
			return true;
		},
	});
	assert.equal(raced.success, false);
	if (!raced.success) {
		assert.equal(raced.issues[0]?.code, "DIRECTORY_EXISTS");
	}
	assert.equal(readFileSync(join(racedDir, "keep.txt"), "utf8"), "precious");

	// Trusted via callback -> succeeds and creates scaffold + firewake/ files.
	let promptedCommands = 0;
	const created = await createWorkspace({
		name: "trusted-app",
		parentDirectory: base,
		type: "thirdparty-fake-type",
		registry: registry.url,
		packageManager: "pnpm",
		inheritStdio: false,
		confirmTrust: async (req) => {
			promptedCommands = req.commands.length;
			return true;
		},
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	assert.equal(promptedCommands, 1);
	if (!created.success) return;
	assert.equal(created.scaffolded, true);
	assert.equal(created.workspace.config.type, "thirdparty-fake-type");
	assert.equal(
		readFileSync(join(base, "trusted-app", "hello.txt"), "utf8"),
		"pnpm",
	);
	assert.equal(
		existsSync(join(base, "trusted-app", "firewake", ".gitignore")),
		true,
	);

	// Failing scaffold rolls back partially created target directory.
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-failing-test",
			id: "failing-test",
			kind: "project-type",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"const fs=require('node:fs');fs.mkdirSync(process.argv[1]);process.exit(1)",
							"{{projectName}}",
						],
					],
				},
			},
		}),
	);
	const failed = await createWorkspace({
		name: "failed-app",
		parentDirectory: base,
		type: "@firewake/plugin-failing-test",
		registry: registry.url,
		inheritStdio: false,
	});
	assert.equal(failed.success, false);
	if (!failed.success) {
		assert.equal(failed.issues[0]?.code, "SCAFFOLD_FAILED");
	}
	assert.equal(existsSync(join(base, "failed-app")), false);

	// Scaffold that exits 0 without creating directory -> SCAFFOLD_DID_NOT_CREATE_DIRECTORY.
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-noop-test",
			id: "noop-test",
			kind: "project-type",
			commands: {
				new: {
					default: [[process.execPath, "-e", "process.exit(0)"]],
				},
			},
		}),
	);
	const noop = await createWorkspace({
		name: "noop-app",
		parentDirectory: base,
		type: "@firewake/plugin-noop-test",
		registry: registry.url,
		inheritStdio: false,
	});
	assert.equal(noop.success, false);
	if (!noop.success) {
		assert.equal(noop.issues[0]?.code, "SCAFFOLD_DID_NOT_CREATE_DIRECTORY");
	}

	// Scaffold that creates conflicting firewake/ folder -> rolled back.
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-conflict-test",
			id: "conflict-test",
			kind: "project-type",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"require('node:fs').mkdirSync(process.argv[1]+'/firewake',{recursive:true})",
							"{{projectName}}",
						],
					],
				},
			},
		}),
	);
	const conflict = await createWorkspace({
		name: "conflict-app",
		parentDirectory: base,
		type: "@firewake/plugin-conflict-test",
		registry: registry.url,
		inheritStdio: false,
	});
	assert.equal(conflict.success, false);
	if (!conflict.success) {
		assert.equal(conflict.issues[0]?.code, "SCAFFOLD_FAILED");
	}
	assert.equal(existsSync(join(base, "conflict-app")), false);

	// Project-type plugin missing commands.new.default is rejected pre-install with PLUGIN_INVALID.
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-no-cmd",
			id: "no-cmd",
			kind: "project-type",
		}),
	);
	const noCmd = await createWorkspace({
		name: "no-cmd-app",
		parentDirectory: base,
		type: "@firewake/plugin-no-cmd",
		registry: registry.url,
		inheritStdio: false,
	});
	assert.equal(noCmd.success, false);
	if (!noCmd.success) {
		assert.equal(noCmd.issues[0]?.code, "PLUGIN_INVALID");
	}
	assert.equal(existsSync(join(base, "no-cmd-app")), false);
});

test("plugin operations enforce immutable project-type pre-install, manage integrations, restore install, and respect tooling lock", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-sample-type",
			version: "1.0.0",
			id: "sample-type",
			kind: "project-type",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"require('node:fs').mkdirSync(process.argv[1])",
							"{{projectName}}",
						],
					],
				},
			},
		}),
	);
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-other-type",
			version: "1.0.0",
			id: "other-type",
			kind: "project-type",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"require('node:fs').mkdirSync(process.argv[1])",
							"{{projectName}}",
						],
					],
				},
			},
		}),
	);
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-sample-int",
			version: "1.0.0",
			id: "sample-int",
			kind: "integration",
		}),
	);

	// Plain workspace: rejected addPlugin touches zero files (no firewake/node_modules or package.json created).
	const plainCreated = await createWorkspace({
		name: "plain-project",
		parentDirectory: base,
	});
	assert.equal(plainCreated.success, true);
	const plainRoot = join(base, "plain-project");
	const failedPlainAdd = await addPlugin({
		rootDirectory: plainRoot,
		spec: "@firewake/plugin-other-type",
		registry: registry.url,
	});
	assert.equal(failedPlainAdd.success, false);
	if (!failedPlainAdd.success) {
		assert.equal(failedPlainAdd.issues[0]?.code, "PROJECT_TYPE_IMMUTABLE");
	}
	assert.equal(existsSync(join(plainRoot, "firewake", "package.json")), false);
	assert.equal(existsSync(join(plainRoot, "firewake", "node_modules")), false);

	// Typed workspace.
	const created = await createWorkspace({
		name: "my-project",
		parentDirectory: base,
		type: "@firewake/plugin-sample-type",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	const root = join(base, "my-project");

	// Adding active project-type via plugin add is rejected pre-install.
	const overwriteType = await addPlugin({
		rootDirectory: root,
		spec: "@firewake/plugin-sample-type",
		registry: registry.url,
	});
	assert.equal(overwriteType.success, false);
	if (!overwriteType.success) {
		assert.equal(overwriteType.issues[0]?.code, "PROJECT_TYPE_IMMUTABLE");
	}

	// Adding an integration plugin succeeds.
	const added = await addPlugin({
		rootDirectory: root,
		spec: "@firewake/plugin-sample-int",
		registry: registry.url,
	});
	assert.equal(added.success, true, JSON.stringify(added, null, 2));

	// Listing shows both active project-type and integration.
	const listed = await listPlugins(root);
	assert.equal(listed.success, true);
	if (listed.success) {
		assert.equal(listed.plugins.length, 2);
		assert.equal(listed.plugins[0]?.isActiveType, true);
		assert.equal(listed.plugins[1]?.id, "sample-int");
		assert.equal(listed.needsInstall, false);
	}

	// Removing active project-type is rejected with PROJECT_TYPE_IMMUTABLE.
	const removeType = await removePlugin({
		rootDirectory: root,
		plugin: "sample-type",
	});
	assert.equal(removeType.success, false);
	if (!removeType.success) {
		assert.equal(removeType.issues[0]?.code, "PROJECT_TYPE_IMMUTABLE");
	}

	// Updating integration plugin to a newer published version succeeds.
	await registry.publish(
		makePluginManifest({
			name: "@firewake/plugin-sample-int",
			version: "1.1.0",
			id: "sample-int",
			kind: "integration",
		}),
	);
	const updated = await updatePlugin({
		rootDirectory: root,
		plugin: "sample-int",
		registry: registry.url,
	});
	assert.equal(updated.success, true, JSON.stringify(updated, null, 2));
	if (updated.success) {
		assert.equal(updated.updated[0]?.installedVersion, "1.1.0");
	}

	// updatePlugin rejects --to pointing to a different package.
	const crossUpdate = await updatePlugin({
		rootDirectory: root,
		plugin: "sample-type",
		to: "@firewake/plugin-sample-int@1.1.0",
		registry: registry.url,
	});
	assert.equal(crossUpdate.success, false);
	if (!crossUpdate.success) {
		assert.equal(crossUpdate.issues[0]?.code, "PROJECT_TYPE_IMMUTABLE");
	}

	// updatePlugin({ plugin: "constructor" }) safely returns PLUGIN_NOT_FOUND.
	const protoUpdate = await updatePlugin({
		rootDirectory: root,
		plugin: "constructor",
		registry: registry.url,
	});
	assert.equal(protoUpdate.success, false);
	if (!protoUpdate.success) {
		assert.equal(protoUpdate.issues[0]?.code, "PLUGIN_NOT_FOUND");
	}

	// Deleting node_modules -> listPlugins flags needsInstall -> installPlugins restores it.
	rmSync(join(root, "firewake", "node_modules"), {
		force: true,
		recursive: true,
	});
	const beforeInstall = await listPlugins(root);
	assert.equal(beforeInstall.success, true);
	if (beforeInstall.success) {
		assert.equal(beforeInstall.needsInstall, true);
	}
	const installed = await installPlugins({
		rootDirectory: root,
		registry: registry.url,
	});
	assert.equal(installed.success, true, JSON.stringify(installed, null, 2));
	if (installed.success) {
		assert.equal(installed.installedCount, 2);
	}

	// Tooling lock contention returns TOOLING_BUSY.
	const configDir = join(root, "firewake");
	const release = await lock(configDir, {
		lockfilePath: join(configDir, ".tooling.lock"),
		realpath: false,
	});
	try {
		const busy = await installPlugins({
			rootDirectory: root,
			registry: registry.url,
		});
		assert.equal(busy.success, false);
		if (!busy.success) {
			assert.equal(busy.issues[0]?.code, "TOOLING_BUSY");
		}
	} finally {
		await release();
	}

	// Removing integration succeeds.
	const removed = await removePlugin({
		rootDirectory: root,
		plugin: "sample-int",
	});
	assert.equal(removed.success, true);
});

test("runPluginCommands strips parent npm_* env vars and handles spawn failures cleanly", async (t) => {
	const base = tempDir(t);
	const outFile = join(base, "env-check.txt");
	const previous = process.env.npm_config_firewake_leak_test;
	process.env.npm_config_firewake_leak_test = "should-not-leak";
	t.after(() => {
		if (previous === undefined) {
			delete process.env.npm_config_firewake_leak_test;
		} else {
			process.env.npm_config_firewake_leak_test = previous;
		}
	});

	const okResult = await runPluginCommands({
		cwd: base,
		inheritStdio: false,
		commands: [
			{
				executable: process.execPath,
				args: [
					"-e",
					`require('node:fs').writeFileSync(${JSON.stringify(outFile)}, process.env.npm_config_firewake_leak_test ?? 'clean')`,
				],
				argv: [process.execPath],
				display: "node env-check",
			},
		],
	});
	assert.equal(okResult.success, true);
	assert.equal(readFileSync(outFile, "utf8"), "clean");

	const missingCmd = await runPluginCommands({
		cwd: base,
		inheritStdio: false,
		commands: [
			{
				executable: "firewake-nonexistent-binary-12345",
				args: [],
				argv: ["firewake-nonexistent-binary-12345"],
				display: "firewake-nonexistent-binary-12345",
			},
		],
	});
	assert.equal(missingCmd.success, false);
	if (!missingCmd.success) {
		assert.equal(missingCmd.code, "SCAFFOLD_FAILED");
	}
});
