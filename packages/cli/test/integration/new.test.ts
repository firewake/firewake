import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runFirewake } from "../helpers/cli.js";
import { makeTempDirectory } from "../helpers/temp.js";

describe("firewake new", () => {
	it("creates a valid workspace", async () => {
		const parentDirectory = await makeTempDirectory();

		const { error, stdout } = await runFirewake(
			["new", "my-app"],
			parentDirectory,
		);

		expect(error).toBeUndefined();
		expect(stdout).toContain('Created workspace "my-app"');
		expect(stdout).toContain("cd my-app");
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

		const { error } = await runFirewake(["new", "my-app"], parentDirectory);

		expect(error).toMatchObject({
			code: "DIRECTORY_EXISTS",
			oclif: { exit: 2 },
			suggestions: expect.arrayContaining([
				"Choose a different workspace name.",
			]),
		});
		await expect(
			readFile(join(targetDirectory, "keep.txt"), "utf8"),
		).resolves.toBe("keep");
	});

	it("rejects an invalid npm package name without creating a directory", async () => {
		const parentDirectory = await makeTempDirectory();

		const { error } = await runFirewake(["new", "MyApp"], parentDirectory);

		expect(error).toMatchObject({
			code: "INVALID_NAME",
			oclif: { exit: 2 },
		});
		await expect(
			readFile(join(parentDirectory, "MyApp", "firewake", "firewake.yaml")),
		).rejects.toMatchObject({ code: "ENOENT" });
	});
});
