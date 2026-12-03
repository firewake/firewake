import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { runCommand } from "@oclif/test";

const packageRoot = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
);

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
		return await runCommand(args, { root: packageRoot });
	} finally {
		process.chdir(previousCwd);
	}
}
