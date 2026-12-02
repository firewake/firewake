import { describe, expect, it } from "vitest";

import { runCli } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("CLI help", () => {
	it.each([
		[["--help"], "COMMANDS"],
		[["new", "--help"], "Create a new project directory"],
		[["validate", "--help"], "Validate the firewake workspace configuration"],
	])("shows help for %o", async (args, expectedOutput) => {
		const directory = await makeTempDirectory();

		const result = await runCli(args, directory);

		expect(result.exitCode).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toContain(expectedOutput);
	});
});
