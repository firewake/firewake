import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Config } from "@oclif/core";
import { runCommand } from "@oclif/test";

const packageRoot = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);

// Loading the oclif config discovers and reads every command module, which is
// by far the most expensive part of a run (especially on Windows). Load it once
// per test process and reuse it, the same way oclif's own tests do.
let config: Promise<Config> | undefined;

function loadConfig(): Promise<Config> {
	config ??= Config.load(packageRoot);
	return config;
}

/**
 * Runs a firewake command in-process against the built CLI (`dist/`).
 *
 * Commands resolve the workspace from `process.cwd()`, so the working
 * directory is switched for the duration of the call only. This relies on
 * test files running in forked processes (see `vitest.config.ts`).
 */
export async function runFirewake(args: string[], cwd: string) {
	const previousCwd = process.cwd();
	process.chdir(cwd);

	try {
		return await runCommand(args, await loadConfig());
	} finally {
		process.chdir(previousCwd);
	}
}
