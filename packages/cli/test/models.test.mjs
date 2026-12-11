import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

const cli = fileURLToPath(new URL("../bin/run.js", import.meta.url));

function tempDirectory(t) {
	const directory = mkdtempSync(join(tmpdir(), "firewake-cli-models-"));
	t.after(() =>
		rmSync(directory, {
			force: true,
			recursive: true,
			maxRetries: 5,
			retryDelay: 100,
		}),
	);
	return directory;
}

function runCli(args, cwd) {
	const result = spawnSync(process.execPath, [cli, ...args], {
		cwd,
		encoding: "utf8",
		env: { ...process.env, DEBUG: "" },
		timeout: 60_000,
	});
	assert.ifError(result.error);
	return result;
}

test("firewake model create scaffolds YAML and firewake validate checks models", (t) => {
	const parent = tempDirectory(t);

	// Outside a workspace -> FILE_NOT_FOUND
	const outside = runCli(["model", "create", "product"], parent);
	assert.notEqual(outside.status, 0);
	assert.match(outside.stderr, /Code: FILE_NOT_FOUND/);

	// Create workspace
	const createdWs = runCli(["new", "myshop"], parent);
	assert.equal(createdWs.status, 0, createdWs.stderr);
	const projectDir = join(parent, "myshop");

	// Create model
	const createdModel = runCli(
		["model", "create", "product", "--description", "Catalog item"],
		projectDir,
	);
	assert.equal(createdModel.status, 0, createdModel.stderr);
	assert.match(createdModel.stdout, /Created model "product"/);

	const modelPath = join(projectDir, "firewake", "models", "product.yaml");
	assert.equal(existsSync(modelPath), true);
	const raw = readFileSync(modelPath, "utf8");
	assert.match(raw, /name: product/);
	assert.match(raw, /description: Catalog item/);

	// Duplicate fails with MODEL_EXISTS
	const dup = runCli(["model", "create", "product"], projectDir);
	assert.notEqual(dup.status, 0);
	assert.match(dup.stderr, /Code: MODEL_EXISTS/);

	// Validate passes and prints model count
	const valid = runCli(["validate"], projectDir);
	assert.equal(valid.status, 0, valid.stderr);
	assert.match(valid.stdout, /is valid \(1 model\)/);

	// Corrupt model YAML with name mismatch -> validate fails
	writeFileSync(
		modelPath,
		"schemaVersion: 1\nname: other\nattributes:\n  id:\n    type: string\n",
		"utf8",
	);
	const invalid = runCli(["validate"], projectDir);
	assert.notEqual(invalid.status, 0);
	assert.match(invalid.stderr, /Model validation failed/);
	assert.match(invalid.stderr, /Code: NAME_MISMATCH/);
});

test("firewake validate reports missing relation targets as warnings and fails with --strict or invalid inverse", (t) => {
	const parent = tempDirectory(t);
	const createdWs = runCli(["new", "relshop"], parent);
	assert.equal(createdWs.status, 0, createdWs.stderr);
	const projectDir = join(parent, "relshop");

	assert.equal(runCli(["model", "create", "order"], projectDir).status, 0);
	const orderPath = join(projectDir, "firewake", "models", "order.yaml");
	writeFileSync(
		orderPath,
		[
			"schemaVersion: 1",
			"name: order",
			"attributes:",
			"  id:",
			"    type: string",
			"    required: true",
			"relations:",
			"  customer:",
			"    type: many-to-one",
			"    target: customer",
			"",
		].join("\n"),
		"utf8",
	);

	// Default validate exits 0 with warning
	const warnRun = runCli(["validate"], projectDir);
	assert.equal(warnRun.status, 0, warnRun.stderr);
	assert.match(warnRun.stderr, /targets unknown model "customer"/);
	assert.match(warnRun.stdout, /1 warning/);

	// --strict fails with non-zero exit code
	const strictRun = runCli(["validate", "--strict"], projectDir);
	assert.notEqual(strictRun.status, 0);
	assert.match(strictRun.stderr, /Code: UNKNOWN_RELATION_TARGET/);

	// Incompatible inverse fails even without --strict
	assert.equal(runCli(["model", "create", "customer"], projectDir).status, 0);
	writeFileSync(
		orderPath,
		[
			"schemaVersion: 1",
			"name: order",
			"attributes:",
			"  id:",
			"    type: string",
			"relations:",
			"  customer:",
			"    type: many-to-one",
			"    target: customer",
			"    inverse: orders",
			"",
		].join("\n"),
		"utf8",
	);
	writeFileSync(
		join(projectDir, "firewake", "models", "customer.yaml"),
		[
			"schemaVersion: 1",
			"name: customer",
			"attributes:",
			"  id:",
			"    type: string",
			"relations:",
			"  orders:",
			"    type: many-to-one",
			"    target: order",
			"",
		].join("\n"),
		"utf8",
	);

	const badInverse = runCli(["validate"], projectDir);
	assert.notEqual(badInverse.status, 0);
	assert.match(badInverse.stderr, /Code: INVALID_RELATION_INVERSE/);
});
