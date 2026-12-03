import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runBin } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

// End-to-end checks of the real `bin/run.js` entrypoint. Command behavior is
// covered in-process by the other integration tests; these only verify what
// in-process tests cannot: bin wiring, command discovery, and process exit codes.
describe("firewake bin", () => {
	it("lists the available commands", async () => {
		const directory = await makeTempDirectory();

		const result = await runBin(["--help"], directory);

		expect(result.exitCode).toBe(0);
		expect(result.stdout).toContain("COMMANDS");
		expect(result.stdout).toContain("new");
		expect(result.stdout).toContain("validate");
	});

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
