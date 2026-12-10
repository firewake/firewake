import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/run.js", import.meta.url));
const launcher = new URL("./fixtures/studio-launcher.mjs", import.meta.url)
	.href;

function tempDirectory(t) {
	const directory = mkdtempSync(join(tmpdir(), "firewake-cli-"));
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

function runNode(args, cwd, scenario = "") {
	const result = spawnSync(process.execPath, args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, DEBUG: "", FIREWAKE_TEST_LAUNCHER: scenario },
		timeout: 60_000,
	});
	assert.ifError(result.error);
	return result;
}

test("the CLI prints the stable error code and exits with oclif's status", (t) => {
	const result = runNode([cli, "validate"], tempDirectory(t));

	assert.equal(result.status, 2, result.stderr);
	assert.match(result.stderr, /^\[ERROR\] Workspace validation failed\./);
	assert.match(result.stderr, /^Code: FILE_NOT_FOUND$/m);
	assert.match(result.stderr, /^Suggestions:$/m);
});

test("programmatic callers receive the error without CLI diagnostics on stderr", (t) => {
	const entry = JSON.stringify(
		new URL("../dist/index.js", import.meta.url).href,
	);
	const script = `
		import assert from "node:assert/strict";
		import { run } from ${entry};
		await assert.rejects(run(["validate"], ${JSON.stringify(cli)}), {
			code: "FILE_NOT_FOUND",
		});
		process.exitCode = 0;
	`;

	const result = runNode(
		["--input-type=module", "--eval", script, "--", cli],
		tempDirectory(t),
	);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});

test("Studio handles browser launcher outcomes and port errors", async (t) => {
	const directory = tempDirectory(t);
	const config = join(directory, "firewake");
	mkdirSync(config);
	writeFileSync(
		join(config, "firewake.yaml"),
		"schemaVersion: 1\nname: test-workspace\n",
	);

	for (const scenario of [
		"already-exited",
		"already-signaled",
		"async-exit",
		"async-failure",
		"success",
		"occupied-port",
	]) {
		await t.test(scenario, () => {
			const result = runNode(
				["--import", launcher, cli, "studio"],
				directory,
				scenario,
			);

			if (scenario === "occupied-port") {
				assert.equal(result.status, 2, result.stderr);
				assert.match(result.stderr, /^Code: EADDRINUSE$/m);
				assert.match(result.stderr, /Choose another port with --port/);
				return;
			}

			assert.equal(result.status, 0, result.stderr);
			assert.match(result.stdout, /Studio running at http:/);
			assert.equal(
				result.stderr.trim(),
				scenario === "success"
					? ""
					: "[WARN] Could not open a browser. Open http://127.0.0.1:54321 manually.",
			);
		});
	}
});
