import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runCli } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("firewake validate", () => {
	async function writeConfig(directory: string, source: string): Promise<void> {
		const configDirectory = join(directory, "firewake");
		await mkdir(configDirectory);
		await writeFile(join(configDirectory, "firewake.yaml"), source, "utf8");
	}

	it("accepts a valid workspace", async () => {
		const directory = await makeTempDirectory();
		await writeConfig(directory, "schemaVersion: 1\nname: my-app\n");

		const result = await runCli(["validate"], directory);

		expect(result.exitCode).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toContain('Workspace "my-app" is valid.');
	});

	it("reports a missing workspace config", async () => {
		const directory = await makeTempDirectory();

		const result = await runCli(["validate"], directory);

		expect(result.exitCode).toBe(2);
		expect(`${result.stdout}${result.stderr}`).toContain("FILE_NOT_FOUND");
	});

	it("reports an invalid schema", async () => {
		const directory = await makeTempDirectory();
		await writeConfig(directory, "schemaVersion: 1\nname: MyApp\n");

		const result = await runCli(["validate"], directory);

		expect(result.exitCode).toBe(2);
		expect(`${result.stdout}${result.stderr}`).toContain("INVALID_SCHEMA");
	});
});
