import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runBin } from "../helpers/bin.js";
import { makeTempDirectory } from "../helpers/temp.js";

// Validation rules and workspace handling are tested in `@firewake/core`. These
// tests only verify what the CLI itself adds: that the real `bin/run.js`
// starts, wires the commands to core, and reports failures via exit codes.
describe("firewake bin", () => {
	it("creates and validates a workspace", async () => {
		const parentDirectory = await makeTempDirectory();

		const created = await runBin(["new", "my-app"], parentDirectory);
		const validated = await runBin(
			["validate"],
			join(parentDirectory, "my-app"),
		);

		expect(created.exitCode).toBe(0);
		expect(validated.exitCode).toBe(0);
		expect(validated.stdout).toContain('Workspace "my-app" is valid.');
	});

	it("exits with a non-zero code when validation fails", async () => {
		const directory = await makeTempDirectory();

		const result = await runBin(["validate"], directory);

		expect(result.exitCode).toBe(2);
		expect(result.stderr).toContain("FILE_NOT_FOUND");
	});
});
