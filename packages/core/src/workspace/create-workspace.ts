import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { stringify } from "yaml";

import type { LoadedWorkspace } from "./load-workspace";
import { type WorkspaceConfig, workspaceSchema } from "./workspace.schema";
import {
	workspaceConfigDirectory,
	workspaceConfigPath,
} from "./workspace-paths";

export interface CreateWorkspaceIssue {
	code: "DIRECTORY_EXISTS" | "INVALID_NAME" | "WRITE_FAILED";
	message: string;
}

export type CreateWorkspaceResult =
	| { success: true; workspace: LoadedWorkspace }
	| {
			success: false;
			rootDirectory: string;
			issues: CreateWorkspaceIssue[];
	  };

export interface CreateWorkspaceOptions {
	name: string;
	parentDirectory: string;
}

function hasCode(error: unknown, code: string): boolean {
	return (
		error !== null &&
		typeof error === "object" &&
		"code" in error &&
		error.code === code
	);
}

async function pathExists(path: string): Promise<boolean> {
	try {
		await lstat(path);
		return true;
	} catch (error) {
		if (hasCode(error, "ENOENT")) {
			return false;
		}

		throw error;
	}
}

async function removeDirectoryBestEffort(directory: string): Promise<void> {
	try {
		await rm(directory, { force: true, recursive: true });
	} catch {
		// The original write error is more useful than a cleanup failure.
	}
}

export async function createWorkspace(
	options: CreateWorkspaceOptions,
): Promise<CreateWorkspaceResult> {
	const name = options.name.trim();
	const parentDirectory = resolve(options.parentDirectory);
	const rootDirectory = join(parentDirectory, name);

	const config: WorkspaceConfig = {
		schemaVersion: 1,
		name,
	};

	const parsed = workspaceSchema.safeParse(config);

	if (!parsed.success) {
		return {
			success: false,
			rootDirectory,
			issues: [
				{
					code: "INVALID_NAME",
					message:
						parsed.error.issues[0]?.message ??
						"Name is not a valid workspace name.",
				},
			],
		};
	}

	const configPath = workspaceConfigPath(rootDirectory);

	try {
		if (await pathExists(rootDirectory)) {
			return {
				success: false,
				rootDirectory,
				issues: [
					{
						code: "DIRECTORY_EXISTS",
						message: `A file or directory already exists at ${rootDirectory}.`,
					},
				],
			};
		}
	} catch {
		return {
			success: false,
			rootDirectory,
			issues: [
				{
					code: "WRITE_FAILED",
					message: `Could not access workspace location at ${rootDirectory}.`,
				},
			],
		};
	}

	let stagingDirectory: string | undefined;

	try {
		stagingDirectory = await mkdtemp(join(parentDirectory, ".firewake-"));
		const stagingConfigDirectory = workspaceConfigDirectory(stagingDirectory);
		const stagingConfigPath = workspaceConfigPath(stagingDirectory);

		await mkdir(stagingConfigDirectory);
		await writeFile(stagingConfigPath, stringify(parsed.data), "utf8");
		await rename(stagingDirectory, rootDirectory);
	} catch (error) {
		if (stagingDirectory !== undefined) {
			await removeDirectoryBestEffort(stagingDirectory);
		}

		let targetExists = false;

		try {
			targetExists =
				hasCode(error, "EEXIST") ||
				hasCode(error, "ENOTEMPTY") ||
				(await pathExists(rootDirectory));
		} catch {
			return {
				success: false,
				rootDirectory,
				issues: [
					{
						code: "WRITE_FAILED",
						message: `Could not create workspace at ${rootDirectory}.`,
					},
				],
			};
		}

		if (targetExists) {
			return {
				success: false,
				rootDirectory,
				issues: [
					{
						code: "DIRECTORY_EXISTS",
						message: `A file or directory already exists at ${rootDirectory}.`,
					},
				],
			};
		}

		return {
			success: false,
			rootDirectory,
			issues: [
				{
					code: "WRITE_FAILED",
					message: `Could not create workspace at ${rootDirectory}.`,
				},
			],
		};
	}

	return {
		success: true,
		workspace: {
			rootDirectory,
			configPath,
			config: parsed.data,
		},
	};
}
