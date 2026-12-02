import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runCli } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("firewake new", () => {
	it("creates a valid workspace", async () => {
		const parentDirectory = await makeTempDirectory();

		const result = await runCli(["new", "my-app"], parentDirectory);

		expect(result.exitCode).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toContain('Created workspace "my-app"');
		expect(result.stdout).toContain("cd my-app");
		await expect(
			readFile(
				join(parentDirectory, "my-app", "firewake", "firewake.yaml"),
				"utf8",
			),
		).resolves.toContain("name: my-app");
	});

	it("does not overwrite an existing target", async () => {
		const parentDirectory = await makeTempDirectory();
		const targetDirectory = join(parentDirectory, "my-app");
		await mkdir(targetDirectory);
		await writeFile(join(targetDirectory, "keep.txt"), "keep", "utf8");

		const result = await runCli(["new", "my-app"], parentDirectory);

		expect(result.exitCode).toBe(2);
		expect(`${result.stdout}${result.stderr}`).toContain("DIRECTORY_EXISTS");
		await expect(
			readFile(join(targetDirectory, "keep.txt"), "utf8"),
		).resolves.toBe("keep");
	});

	it("rejects an invalid npm package name without creating a directory", async () => {
		const parentDirectory = await makeTempDirectory();

		const result = await runCli(["new", "MyApp"], parentDirectory);

		expect(result.exitCode).toBe(2);
		expect(`${result.stdout}${result.stderr}`).toContain("INVALID_NAME");
		await expect(
			readFile(
				join(parentDirectory, "MyApp", "firewake", "firewake.yaml"),
				"utf8",
			),
		).rejects.toMatchObject({ code: "ENOENT" });
	});
});
