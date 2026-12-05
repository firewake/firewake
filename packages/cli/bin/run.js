#!/usr/bin/env node

import { flush, handle, run } from "@oclif/core";

import { renderCommandError } from "../dist/util/command-error.js";

try {
	await run(undefined, import.meta.url);
	await flush();
} catch (error) {
	const exitCode = renderCommandError(error);
	if (exitCode === undefined) await handle(error);
	else process.exitCode = exitCode;
}
