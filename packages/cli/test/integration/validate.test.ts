import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runFirewake } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

async function writeConfig(directory: string, source: string): Promise<void> {
	const configDirectory = join(directory, "firewake");
	await mkdir(configDirectory);
	await writeFile(join(configDirectory, "firewake.yaml"), source, "utf8");
}

describe("firewake validate", () => {
	it("accepts a valid workspace", async () => {
		const directory = await makeTempDirectory();
		await writeConfig(directory, "schemaVersion: 1\nname: my-app\n");

		const { error, stdout } = await runFirewake(["validate"], directory);

		expect(error).toBeUndefined();
		expect(stdout).toContain('Workspace "my-app" is valid.');
	});

	it("reports a missing workspace config", async () => {
		const directory = await makeTempDirectory();

		const { error } = await runFirewake(["validate"], directory);

		expect(error).toMatchObject({
			code: "FILE_NOT_FOUND",
			oclif: { exit: 2 },
			suggestions: [expect.stringContaining("firewake new <name>")],
		});
	});

	it("reports an invalid schema", async () => {
		const directory = await makeTempDirectory();
		await writeConfig(directory, "schemaVersion: 1\nname: MyApp\n");

		const { error } = await runFirewake(["validate"], directory);

		expect(error).toMatchObject({
			code: "INVALID_SCHEMA",
			oclif: { exit: 2 },
		});
	});
});
