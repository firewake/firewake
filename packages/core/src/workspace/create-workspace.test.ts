import * as fs from "node:fs/promises";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { createWorkspace } from "./create-workspace";
import { loadWorkspace } from "./load-workspace";

vi.mock("node:fs/promises", async (importOriginal) => {
	const original = await importOriginal<typeof import("node:fs/promises")>();

	return { ...original, writeFile: vi.fn(original.writeFile) };
});

describe("createWorkspace", () => {
	const tempDirectories: string[] = [];

	afterEach(async () => {
		await Promise.all(
			tempDirectories
				.splice(0)
				.map((directory) => rm(directory, { force: true, recursive: true })),
		);
	});

	async function makeTempDirectory(): Promise<string> {
		const directory = await mkdtemp(join(tmpdir(), "firewake-create-"));
		tempDirectories.push(directory);
		return directory;
	}

	it("creates a workspace that can be loaded again", async () => {
		const parentDirectory = await makeTempDirectory();

		const result = await createWorkspace({ name: "my-app", parentDirectory });

		expect(result).toMatchObject({
			success: true,
			workspace: {
				rootDirectory: join(parentDirectory, "my-app"),
				config: { schemaVersion: 1, name: "my-app" },
			},
		});
		if (!result.success) {
			return;
		}

		const source = await readFile(result.workspace.configPath, "utf8");
		expect(source).toContain("name: my-app");
		await expect(
			loadWorkspace(result.workspace.rootDirectory),
		).resolves.toEqual({ success: true, workspace: result.workspace });
	});

	it("does not touch an existing target", async () => {
		const parentDirectory = await makeTempDirectory();
		await mkdir(join(parentDirectory, "my-app"));

		const result = await createWorkspace({ name: "my-app", parentDirectory });

		expect(result).toMatchObject({
			success: false,
			issues: [{ code: "DIRECTORY_EXISTS" }],
		});
	});

	it("leaves no partial directory behind when writing fails", async () => {
		const parentDirectory = await makeTempDirectory();
		vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error("disk full"));

		const result = await createWorkspace({ name: "my-app", parentDirectory });

		expect(result).toMatchObject({
			success: false,
			issues: [{ code: "WRITE_FAILED" }],
		});
		expect(await fs.readdir(parentDirectory)).toEqual([]);
	});
});
