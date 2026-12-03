import { describe, expect, it } from "vitest";

import { runFirewake } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("firewake help", () => {
	it.each([
		[["--help"], "COMMANDS"],
		[["new", "--help"], "Create a new project directory"],
		[["validate", "--help"], "Validate the firewake workspace configuration"],
	])("shows help for %o", async (args, expectedOutput) => {
		const directory = await makeTempDirectory();

		const { error, stdout } = await runFirewake(args, directory);

		expect(error).toBeUndefined();
		expect(stdout).toContain(expectedOutput);
	});
});
