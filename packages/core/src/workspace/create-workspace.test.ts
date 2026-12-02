import * as fs from "node:fs/promises";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { createWorkspace } from "./create-workspace";
import { loadWorkspace } from "./load-workspace";

vi.mock("node:fs/promises", async (importOriginal) => {
	const original = await importOriginal<typeof import("node:fs/promises")>();

	return {
		...original,
		lstat: vi.fn(original.lstat),
		writeFile: vi.fn(original.writeFile),
	};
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

	it("creates a workspace directory with firewake.yaml", async () => {
		const parentDirectory = await makeTempDirectory();

		const result = await createWorkspace({
			name: "my-app",
			parentDirectory,
		});

		expect(result.success).toBe(true);

		if (!result.success) {
			return;
		}

		expect(result.workspace.rootDirectory).toBe(
			join(parentDirectory, "my-app"),
		);
		expect(result.workspace.configPath).toBe(
			join(parentDirectory, "my-app", "firewake", "firewake.yaml"),
		);
		expect(result.workspace.config).toEqual({
			schemaVersion: 1,
			name: "my-app",
		});

		const source = await readFile(result.workspace.configPath, "utf8");
		expect(source).toContain("schemaVersion: 1");
		expect(source).toContain("name: my-app");

		const loaded = await loadWorkspace(result.workspace.rootDirectory);
		expect(loaded).toEqual({
			success: true,
			workspace: result.workspace,
		});
	});

	it("rejects when the target directory already exists", async () => {
		const parentDirectory = await makeTempDirectory();
		await mkdir(join(parentDirectory, "my-app"));

		const result = await createWorkspace({
			name: "my-app",
			parentDirectory,
		});

		expect(result).toMatchObject({
			success: false,
			issues: [{ code: "DIRECTORY_EXISTS" }],
		});
	});

	it("does not modify a file at the target path", async () => {
		const parentDirectory = await makeTempDirectory();
		const targetPath = join(parentDirectory, "my-app");
		await fs.writeFile(targetPath, "existing", "utf8");

		const result = await createWorkspace({
			name: "my-app",
			parentDirectory,
		});

		expect(result).toMatchObject({
			success: false,
			issues: [{ code: "DIRECTORY_EXISTS" }],
		});
		expect(await readFile(targetPath, "utf8")).toBe("existing");
	});

	it("removes the staging directory when writing the config fails", async () => {
		const parentDirectory = await makeTempDirectory();
		vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error("disk full"));

		const result = await createWorkspace({
			name: "my-app",
			parentDirectory,
		});

		expect(result).toMatchObject({
			success: false,
			issues: [{ code: "WRITE_FAILED" }],
		});
		expect(await fs.readdir(parentDirectory)).toEqual([]);
		vi.mocked(fs.writeFile).mockClear();
	});

	it("returns WRITE_FAILED when recovery cannot inspect the target path", async () => {
		const parentDirectory = await makeTempDirectory();
		const rootDirectory = join(parentDirectory, "my-app");
		const accessError = Object.assign(new Error("permission denied"), {
			code: "EACCES",
		});
		const actualLstat = await vi
			.importActual<typeof import("node:fs/promises")>("node:fs/promises")
			.then((module) => module.lstat);

		vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error("disk full"));

		let rootLstatCalls = 0;
		vi.mocked(fs.lstat).mockImplementation(async (path, options) => {
			if (String(path) === rootDirectory) {
				rootLstatCalls += 1;
				if (rootLstatCalls > 1) {
					throw accessError;
				}
			}

			return actualLstat(path as never, options as never);
		});

		try {
			const result = await createWorkspace({
				name: "my-app",
				parentDirectory,
			});

			expect(result).toMatchObject({
				success: false,
				rootDirectory,
				issues: [{ code: "WRITE_FAILED" }],
			});
		} finally {
			vi.mocked(fs.writeFile).mockClear();
			vi.mocked(fs.lstat).mockImplementation(actualLstat);
		}
	});

	it("trims names before creating the workspace", async () => {
		const parentDirectory = await makeTempDirectory();

		const result = await createWorkspace({
			name: " my-app ",
			parentDirectory,
		});

		expect(result).toMatchObject({
			success: true,
			workspace: { rootDirectory: join(parentDirectory, "my-app") },
		});
	});

	it("rejects invalid npm package names", async () => {
		const parentDirectory = await makeTempDirectory();

		for (const name of ["", "   ", ".", "..", "a/b", "a\\b", "MyApp", "con"]) {
			const result = await createWorkspace({
				name,
				parentDirectory,
			});

			expect(result).toMatchObject({
				success: false,
				issues: [{ code: "INVALID_NAME" }],
			});
		}
	});
});
