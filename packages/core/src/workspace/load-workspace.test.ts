import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { loadWorkspace } from "./load-workspace";

describe("loadWorkspace", () => {
	const tempDirectories: string[] = [];

	afterEach(async () => {
		await Promise.all(
			tempDirectories
				.splice(0)
				.map((directory) => rm(directory, { force: true, recursive: true })),
		);
	});

	async function makeTempDirectory(): Promise<string> {
		const directory = await mkdtemp(join(tmpdir(), "firewake-load-"));
		tempDirectories.push(directory);
		return directory;
	}

	async function writeConfig(
		rootDirectory: string,
		source: string,
	): Promise<void> {
		const configDirectory = join(rootDirectory, "firewake");
		await mkdir(configDirectory);
		await writeFile(join(configDirectory, "firewake.yaml"), source, "utf8");
	}

	it("loads a valid workspace from the given directory", async () => {
		const rootDirectory = await makeTempDirectory();
		await writeConfig(rootDirectory, "schemaVersion: 1\nname: my-app\n");

		await expect(loadWorkspace(rootDirectory)).resolves.toMatchObject({
			success: true,
			workspace: {
				rootDirectory,
				config: { schemaVersion: 1, name: "my-app" },
			},
		});
	});

	it("reports a missing config file", async () => {
		const rootDirectory = await makeTempDirectory();

		await expect(loadWorkspace(rootDirectory)).resolves.toMatchObject({
			success: false,
			configPath: join(rootDirectory, "firewake", "firewake.yaml"),
			issues: [{ code: "FILE_NOT_FOUND" }],
		});
	});

	it.each([
		["invalid YAML", "schemaVersion: [\nname: my-app\n", "INVALID_YAML"],
		[
			"wrong schema version",
			"schemaVersion: 2\nname: my-app\n",
			"INVALID_SCHEMA",
		],
		[
			"unknown field",
			"schemaVersion: 1\nname: my-app\nunknown: true\n",
			"INVALID_SCHEMA",
		],
		[
			"invalid workspace name",
			"schemaVersion: 1\nname: MyApp\n",
			"INVALID_SCHEMA",
		],
	])("reports %s", async (_description, source, code) => {
		const rootDirectory = await makeTempDirectory();
		await writeConfig(rootDirectory, source);

		const result = await loadWorkspace(rootDirectory);

		expect(result).toMatchObject({
			success: false,
			issues: [{ code }],
		});
	});

	it("does not discover a workspace in child directories", async () => {
		const parentDirectory = await makeTempDirectory();
		const childDirectory = join(parentDirectory, "child");
		await mkdir(childDirectory);
		await writeConfig(childDirectory, "schemaVersion: 1\nname: my-app\n");

		await expect(loadWorkspace(parentDirectory)).resolves.toMatchObject({
			success: false,
			issues: [{ code: "FILE_NOT_FOUND" }],
		});
	});

	it("does not discover a workspace in parent directories", async () => {
		const parentDirectory = await makeTempDirectory();
		const childDirectory = join(parentDirectory, "child");
		await writeConfig(parentDirectory, "schemaVersion: 1\nname: my-app\n");
		await mkdir(childDirectory);

		await expect(loadWorkspace(childDirectory)).resolves.toMatchObject({
			success: false,
			issues: [{ code: "FILE_NOT_FOUND" }],
		});
	});
});
