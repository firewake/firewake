import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { startMockRegistry } from "../../core/test/mock-registry.mjs";

const cli = fileURLToPath(new URL("../bin/run.js", import.meta.url));
const nextjsPluginDir = fileURLToPath(
	new URL("../../../plugins/nextjs", import.meta.url),
);

function tempDirectory(t) {
	const directory = mkdtempSync(join(tmpdir(), "firewake-cli-plugins-"));
	t.after(() => rmSync(directory, { force: true, recursive: true }));
	return directory;
}

function runCli(args, cwd, options = {}) {
	const env = options.env ?? {
		...process.env,
		DEBUG: "",
		CI: "true",
		...options.extraEnv,
	};
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [cli, ...args], {
			cwd,
			env,
			stdio: ["pipe", "pipe", "pipe"],
		});
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => {
			stdout += chunk.toString("utf8");
		});
		child.stderr.on("data", (chunk) => {
			stderr += chunk.toString("utf8");
		});
		child.once("error", reject);
		child.once("close", (status) => {
			resolve({ status, stdout, stderr });
		});
		child.stdin.end(options.input ?? "");
	});
}

async function seedFakePlugins(registry) {
	await registry.publish({
		name: "thirdparty-plugin-fake-type",
		version: "1.0.0",
		firewake: {
			pluginVersion: 1,
			id: "fake-type",
			kind: "project-type",
			displayName: "Fake Type",
			description: "Test project-type plugin",
			commands: {
				new: {
					default: [
						[
							process.execPath,
							"-e",
							"const fs=require('node:fs');fs.mkdirSync(process.argv[1]);fs.writeFileSync(process.argv[1]+'/scaffolded.txt','ok:'+process.argv[1]+':'+process.argv[2])",
							"{{projectName}}",
							"{{packageManager}}",
						],
					],
				},
			},
		},
	});
	await registry.publish({
		name: "thirdparty-plugin-fake-integration",
		version: "1.0.0",
		firewake: {
			pluginVersion: 1,
			id: "fake-integration",
			kind: "integration",
			displayName: "Fake Integration",
			description: "Test integration plugin",
		},
	});
}

test("firewake new with third-party plugin requires --yes non-interactively, scaffolds with --yes, and supports full plugin lifecycle", async (t) => {
	const base = tempDirectory(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());
	await seedFakePlugins(registry);

	const regOpts = { extraEnv: { FIREWAKE_NPM_REGISTRY: registry.url } };

	// Non-interactive without --yes fails with PLUGIN_UNTRUSTED.
	const untrusted = await runCli(
		["new", "untrusted-demo", "--type", "thirdparty-plugin-fake-type"],
		base,
		regOpts,
	);
	assert.notEqual(untrusted.status, 0);
	assert.match(untrusted.stderr, /^Code: PLUGIN_UNTRUSTED$/m);
	assert.equal(existsSync(join(base, "untrusted-demo")), false);

	// Positional + --type together fails cleanly.
	const duplicate = await runCli(
		["new", "dup-demo", "nextjs", "--type", "nextjs"],
		base,
		regOpts,
	);
	assert.notEqual(duplicate.status, 0);
	assert.match(duplicate.stderr, /not both/);

	// With --yes and --package-manager pnpm -> succeeds and runs fake scaffold.
	const created = await runCli(
		[
			"new",
			"demo-app",
			"--type",
			"thirdparty-plugin-fake-type",
			"--package-manager",
			"pnpm",
			"--yes",
		],
		base,
		regOpts,
	);
	assert.equal(created.status, 0, created.stderr);
	assert.match(created.stdout, /Created workspace "demo-app"/);

	const projectDir = join(base, "demo-app");
	assert.equal(
		readFileSync(join(projectDir, "scaffolded.txt"), "utf8"),
		"ok:demo-app:pnpm",
	);

	// validate passes.
	const validated = await runCli(["validate"], projectDir, regOpts);
	assert.equal(validated.status, 0, validated.stderr);
	assert.match(validated.stdout, /thirdparty-plugin-fake-type/);

	// plugin add rejects project-type plugin with PROJECT_TYPE_IMMUTABLE.
	const addType = await runCli(
		["plugin", "add", "thirdparty-plugin-fake-type"],
		projectDir,
		regOpts,
	);
	assert.notEqual(addType.status, 0);
	assert.match(addType.stderr, /^Code: PROJECT_TYPE_IMMUTABLE$/m);

	// plugin add succeeds for integration plugin.
	const addInt = await runCli(
		["plugin", "add", "thirdparty-plugin-fake-integration"],
		projectDir,
		regOpts,
	);
	assert.equal(addInt.status, 0, addInt.stderr);
	assert.match(
		addInt.stdout,
		/Added plugin "thirdparty-plugin-fake-integration/,
	);

	// plugin list displays both plugins.
	const listed = await runCli(["plugin", "list"], projectDir, regOpts);
	assert.equal(listed.status, 0, listed.stderr);
	assert.match(listed.stdout, /thirdparty-plugin-fake-type/);
	assert.match(listed.stdout, /thirdparty-plugin-fake-integration/);

	// Delete node_modules -> firewake install restores both.
	rmSync(join(projectDir, "firewake", "node_modules"), {
		force: true,
		recursive: true,
	});
	const installed = await runCli(["install"], projectDir, regOpts);
	assert.equal(installed.status, 0, installed.stderr);
	assert.match(installed.stdout, /Installed 2 plugins/);

	// plugin update succeeds.
	const updated = await runCli(["plugin", "update"], projectDir, regOpts);
	assert.equal(updated.status, 0, updated.stderr);
	assert.match(updated.stdout, /Updated "thirdparty-plugin-fake-type"/);

	// plugin remove rejects active project-type.
	const removeType = await runCli(
		["plugin", "remove", "fake-type"],
		projectDir,
		regOpts,
	);
	assert.notEqual(removeType.status, 0);
	assert.match(removeType.stderr, /^Code: PROJECT_TYPE_IMMUTABLE$/m);

	// plugin remove succeeds for integration.
	const removeInt = await runCli(
		["plugin", "remove", "fake-integration"],
		projectDir,
		regOpts,
	);
	assert.equal(removeInt.status, 0, removeInt.stderr);
	assert.match(
		removeInt.stdout,
		/Removed plugin "thirdparty-plugin-fake-integration"/,
	);
});

test("firewake new --no-scaffold creates workspace with type without running scaffold", async (t) => {
	const base = tempDirectory(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());
	await seedFakePlugins(registry);

	const result = await runCli(
		["new", "no-scaffold-demo", "thirdparty-plugin-fake-type", "--no-scaffold"],
		base,
		{ extraEnv: { FIREWAKE_NPM_REGISTRY: registry.url } },
	);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(
		existsSync(join(base, "no-scaffold-demo", "scaffolded.txt")),
		false,
	);
	assert.equal(
		existsSync(join(base, "no-scaffold-demo", "firewake", "firewake.yaml")),
		true,
	);
});

test("firewake plugin create followed by firewake plugin check succeeds, and plugins/nextjs passes check", async (t) => {
	const base = tempDirectory(t);
	const createdDir = join(base, "my-new-plugin");

	const created = await runCli(
		[
			"plugin",
			"create",
			createdDir,
			"--name",
			"firewake-plugin-demo",
			"--id",
			"demo",
		],
		base,
	);
	assert.equal(created.status, 0, created.stderr);
	assert.match(created.stdout, /Created plugin "firewake-plugin-demo"/);

	const checked = await runCli(["plugin", "check", createdDir], base);
	assert.equal(checked.status, 0, checked.stderr);
	assert.match(checked.stdout, /is valid/);

	const checkedNextjs = await runCli(
		["plugin", "check", nextjsPluginDir],
		base,
	);
	assert.equal(checkedNextjs.status, 0, checkedNextjs.stderr);
	assert.match(checkedNextjs.stdout, /@firewake\/plugin-nextjs/);
});

test("firewake new with piped non-TTY stdin and CI unset returns PLUGIN_UNTRUSTED instead of crashing", async (t) => {
	const base = tempDirectory(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());
	await seedFakePlugins(registry);

	const env = {
		...process.env,
		DEBUG: "",
		FIREWAKE_NPM_REGISTRY: registry.url,
	};
	delete env.CI;

	const result = await runCli(
		["new", "piped-app", "--type", "thirdparty-plugin-fake-type"],
		base,
		{ env, input: "" },
	);
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /^Code: PLUGIN_UNTRUSTED$/m);
	assert.equal(existsSync(join(base, "piped-app")), false);
});
