#!/usr/bin/env node

import { flush, handle, run } from "@oclif/core";

import { renderCommandError } from "../dist/util/command-error.js";

// Avoid @oclif/core spawning PowerShell + Get-CimInstance on every Windows CLI invocation.
if (process.platform === "win32" && !process.env.SHELL) {
	process.env.SHELL = process.env.COMSPEC || "cmd.exe";
}

try {
	await run(undefined, import.meta.url);
	await flush();
} catch (error) {
	const exitCode = renderCommandError(error);
	if (exitCode === undefined) await handle(error);
	else process.exitCode = exitCode;
}
