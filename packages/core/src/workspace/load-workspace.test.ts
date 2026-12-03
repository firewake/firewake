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

	it("loads a valid workspace", async () => {
		const rootDirectory = await makeTempDirectory();
		await writeConfig(rootDirectory, "schemaVersion: 1\nname: my-app\n");

		await expect(loadWorkspace(rootDirectory)).resolves.toMatchObject({
			success: true,
			workspace: { rootDirectory, config: { name: "my-app" } },
		});
	});

	it("reports a missing config file", async () => {
		const rootDirectory = await makeTempDirectory();

		await expect(loadWorkspace(rootDirectory)).resolves.toMatchObject({
			success: false,
			issues: [{ code: "FILE_NOT_FOUND" }],
		});
	});

	it("rejects a config that violates the schema", async () => {
		const rootDirectory = await makeTempDirectory();
		await writeConfig(rootDirectory, "schemaVersion: 1\nname: MyApp\n");

		await expect(loadWorkspace(rootDirectory)).resolves.toMatchObject({
			success: false,
			issues: [{ code: "INVALID_SCHEMA" }],
		});
	});

	it("only looks in the given directory, not in its parents", async () => {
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
