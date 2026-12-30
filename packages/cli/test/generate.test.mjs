import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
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
	const directory = mkdtempSync(join(tmpdir(), "firewake-cli-generate-"));
	t.after(() => rmSync(directory, { force: true, recursive: true }));
	return directory;
}

function runCli(args, cwd, extraEnv = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [cli, ...args], {
			cwd,
			env: {
				...process.env,
				DEBUG: "",
				CI: "true",
				...extraEnv,
			},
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
		child.once("close", (status) => resolve({ status, stdout, stderr }));
		child.stdin.end();
	});
}

test("firewake generate produces files from @firewake/plugin-nextjs and plugin check verifies templates", async (t) => {
	const base = tempDirectory(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	const manifest = JSON.parse(
		readFileSync(join(nextjsPluginDir, "package.json"), "utf8"),
	);
	await registry.publish(manifest, {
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
	});

	const checkRes = await runCli(["plugin", "check", nextjsPluginDir], base);
	assert.equal(checkRes.status, 0, checkRes.stderr);
	assert.match(
		checkRes.stdout,
		/Verified templates: globals-css, root-layout, home-page, entity-types, entity-index/,
	);

	const regEnv = { FIREWAKE_NPM_REGISTRY: registry.url };
	const created = await runCli(
		["new", "shop", "nextjs", "--no-scaffold"],
		base,
		regEnv,
	);
	assert.equal(created.status, 0, created.stderr);

	const projectDir = join(base, "shop");
	const modelRes = await runCli(["model", "create", "order-item"], projectDir);
	assert.equal(modelRes.status, 0, modelRes.stderr);

	const firstGen = await runCli(["generate"], projectDir);
	assert.equal(firstGen.status, 0, firstGen.stderr);
	assert.match(firstGen.stdout, /created public\/brand\/logo\.svg/);
	assert.match(firstGen.stdout, /created src\/app\/icon\.svg/);
	assert.match(firstGen.stdout, /created src\/app\/globals\.css/);
	assert.match(firstGen.stdout, /created src\/app\/layout\.tsx/);
	assert.match(firstGen.stdout, /created src\/app\/page\.tsx/);
	assert.match(firstGen.stdout, /created src\/models\/order-item\.ts/);
	assert.match(firstGen.stdout, /created src\/models\/index\.ts/);
	assert.match(firstGen.stdout, /Generated 7 files from 1 plugin\./);
	assert.equal(existsSync(join(projectDir, "src/app/layout.tsx")), true);
	assert.match(
		readFileSync(join(projectDir, "src/app/layout.tsx"), "utf8"),
		/const APP_TITLE = "shop";/,
	);
	assert.equal(existsSync(join(projectDir, "src/models/order-item.ts")), true);
	assert.match(
		readFileSync(join(projectDir, "src/models/order-item.ts"), "utf8"),
		/export interface OrderItem \{/,
	);

	const secondGen = await runCli(["generate"], projectDir);
	assert.equal(secondGen.status, 0, secondGen.stderr);
	assert.match(secondGen.stdout, /updated src\/app\/layout\.tsx/);
	assert.match(secondGen.stdout, /updated src\/models\/order-item\.ts/);

	// Edit inside protected region, regenerate, and confirm preservation.
	const orderItemPath = join(projectDir, "src/models/order-item.ts");
	const originalOrderItem = readFileSync(orderItemPath, "utf8");
	const editedOrderItem = originalOrderItem.replace(
		/(\t\/\/ Custom Fields START\r?\n)(\t\/\/ Custom Fields END)/,
		"$1\tcustomNotes?: string;\n$2",
	);
	assert.notEqual(editedOrderItem, originalOrderItem);
	writeFileSync(orderItemPath, editedOrderItem);

	const thirdGen = await runCli(["generate"], projectDir);
	assert.equal(thirdGen.status, 0, thirdGen.stderr);
	assert.match(readFileSync(orderItemPath, "utf8"), /\tcustomNotes\?: string;/);

	// Corrupt a marker and verify CLI fails cleanly without overwriting the file.
	const brokenOrderItem = "// Custom Fields START\n\tcustomNotes?: string;\n";
	writeFileSync(orderItemPath, brokenOrderItem);
	const brokenGen = await runCli(["generate"], projectDir);
	assert.notEqual(brokenGen.status, 0);
	assert.match(brokenGen.stderr, /unclosed protected region "Fields"/);
	assert.equal(readFileSync(orderItemPath, "utf8"), brokenOrderItem);
});
