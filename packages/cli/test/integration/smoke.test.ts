import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { runCli } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("CLI workspace flow", () => {
	it("creates and validates a workspace", async () => {
		const parentDirectory = await makeTempDirectory();
		const created = await runCli(["new", "my-app"], parentDirectory);

		expect(created.exitCode).toBe(0);

		const validated = await runCli(
			["validate"],
			join(parentDirectory, "my-app"),
		);

		expect(validated.exitCode).toBe(0);
		expect(validated.stdout).toContain('Workspace "my-app" is valid.');
	});
});
