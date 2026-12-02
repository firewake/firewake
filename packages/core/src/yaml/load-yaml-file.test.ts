import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { loadYamlFile } from "./load-yaml-file";

describe("loadYamlFile", () => {
	const tempDirectories: string[] = [];
	const schema = z.object({ name: z.string() });

	afterEach(async () => {
		vi.restoreAllMocks();
		await Promise.all(
			tempDirectories
				.splice(0)
				.map((directory) => rm(directory, { force: true, recursive: true })),
		);
	});

	async function makeTempDirectory(): Promise<string> {
		const directory = await mkdtemp(join(tmpdir(), "firewake-yaml-"));
		tempDirectories.push(directory);
		return directory;
	}

	it("loads and validates an existing YAML file", async () => {
		const directory = await makeTempDirectory();
		const filePath = join(directory, "config.yaml");
		await writeFile(filePath, "name: firewake\n", "utf8");

		await expect(loadYamlFile(filePath, schema)).resolves.toEqual({
			success: true,
			data: { name: "firewake" },
		});
	});

	it("maps a missing file to FILE_NOT_FOUND", async () => {
		const directory = await makeTempDirectory();
		const filePath = join(directory, "missing.yaml");

		await expect(loadYamlFile(filePath, schema)).resolves.toMatchObject({
			success: false,
			issues: [
				{ code: "FILE_NOT_FOUND", message: expect.stringContaining(filePath) },
			],
		});
	});
});
