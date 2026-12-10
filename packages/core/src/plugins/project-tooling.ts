import { lstat, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { lock } from "proper-lockfile";
import { z } from "zod";

import {
	workspaceConfigDirectory,
	workspaceGitignorePath,
	workspaceNodeModulesDirectory,
	workspacePackageJsonPath,
	workspacePackageLockPath,
} from "../workspace/workspace-paths";
import { type NpmCommandResult, npmCi, npmInstallFromManifest } from "./npm";

export interface ToolingLockContext {
	getCompromisedError: () => Error | undefined;
}

const DEFAULT_GITIGNORE = "node_modules/\n";
const TOOLING_LOCK_STALE_MS = 60_000;
const TOOLING_LOCK_UPDATE_MS = 15_000;

const toolingPackageJsonSchema = z.object({
	private: z.boolean().optional(),
	dependencies: z.record(z.string(), z.string()).optional(),
});

function isEnoent(error: unknown): boolean {
	return (
		error !== null &&
		typeof error === "object" &&
		"code" in error &&
		error.code === "ENOENT"
	);
}

async function readOptionalFile(filePath: string): Promise<string | undefined> {
	try {
		return await readFile(filePath, "utf8");
	} catch (error) {
		if (isEnoent(error)) return undefined;
		throw error;
	}
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await lstat(filePath);
		return true;
	} catch {
		return false;
	}
}

function emptyDependencies(): Record<string, string> {
	return Object.create(null) as Record<string, string>;
}

export function installedPluginDirectory(
	rootDirectory: string,
	packageName: string,
): string {
	return join(
		workspaceNodeModulesDirectory(rootDirectory),
		...packageName.split("/"),
	);
}

export async function isPluginInstalled(
	rootDirectory: string,
	packageName: string,
): Promise<boolean> {
	const pkgPath = join(
		installedPluginDirectory(rootDirectory, packageName),
		"package.json",
	);
	try {
		return (await stat(pkgPath)).isFile();
	} catch (error) {
		if (isEnoent(error)) return false;
		throw error;
	}
}

export async function readToolingDependencies(
	rootDirectory: string,
): Promise<
	| { success: true; exists: boolean; dependencies: Record<string, string> }
	| { success: false; message: string }
> {
	const pkgPath = workspacePackageJsonPath(rootDirectory);
	const raw = await readOptionalFile(pkgPath);
	if (raw === undefined) {
		return { success: true, exists: false, dependencies: emptyDependencies() };
	}

	let parsedJson: unknown;
	try {
		parsedJson = JSON.parse(raw);
	} catch (error) {
		return {
			success: false,
			message:
				error instanceof Error
					? `Invalid JSON in ${pkgPath}: ${error.message}`
					: `Invalid JSON in ${pkgPath}.`,
		};
	}

	const parsed = toolingPackageJsonSchema.safeParse(parsedJson);
	if (!parsed.success) {
		return {
			success: false,
			message: `Invalid firewake/package.json at ${pkgPath}: ${parsed.error.issues[0]?.message ?? "invalid structure"}.`,
		};
	}

	const dependencies = Object.assign(
		emptyDependencies(),
		parsed.data.dependencies ?? {},
	);
	return { success: true, exists: true, dependencies };
}

export async function ensureToolingFiles(rootDirectory: string): Promise<void> {
	const pkgPath = workspacePackageJsonPath(rootDirectory);
	if ((await readOptionalFile(pkgPath)) === undefined) {
		await writeFile(
			pkgPath,
			`${JSON.stringify({ private: true, dependencies: {} }, null, "\t")}\n`,
			"utf8",
		);
	}

	const gitignorePath = workspaceGitignorePath(rootDirectory);
	const existingGitignore = await readOptionalFile(gitignorePath);
	if (existingGitignore === undefined) {
		await writeFile(gitignorePath, DEFAULT_GITIGNORE, "utf8");
	} else {
		const lines = existingGitignore.split(/\r?\n/).map((line) => line.trim());
		if (!lines.includes("node_modules/") && !lines.includes("node_modules")) {
			const separator =
				existingGitignore.length === 0 || existingGitignore.endsWith("\n")
					? ""
					: "\n";
			await writeFile(
				gitignorePath,
				`${existingGitignore}${separator}node_modules/\n`,
				"utf8",
			);
		}
	}
}

export async function syncToolingNodeModules(
	rootDirectory: string,
	registry?: string,
): Promise<NpmCommandResult> {
	const tooling = await readToolingDependencies(rootDirectory);
	const nodeModulesDir = workspaceNodeModulesDirectory(rootDirectory);

	if (
		!tooling.success ||
		!tooling.exists ||
		Object.keys(tooling.dependencies).length === 0
	) {
		await rm(nodeModulesDir, { force: true, recursive: true }).catch(
			() => undefined,
		);
		return { success: true, stdout: "", stderr: "" };
	}

	const configDir = workspaceConfigDirectory(rootDirectory);
	const hasLockfile = await fileExists(workspacePackageLockPath(rootDirectory));
	return hasLockfile
		? npmCi(configDir, registry)
		: npmInstallFromManifest(configDir, registry);
}

export async function withToolingLock<T>(
	rootDirectory: string,
	action: (context: ToolingLockContext) => Promise<T>,
): Promise<
	| { locked: true; value: T }
	| { locked: false; code: "TOOLING_BUSY"; message: string }
> {
	const configDir = workspaceConfigDirectory(rootDirectory);
	const lockfilePath = join(configDir, ".tooling.lock");

	let compromisedError: Error | undefined;
	let release: (() => Promise<void>) | undefined;
	try {
		release = await lock(configDir, {
			lockfilePath,
			realpath: false,
			stale: TOOLING_LOCK_STALE_MS,
			update: TOOLING_LOCK_UPDATE_MS,
			retries: { retries: 2, minTimeout: 50 },
			onCompromised: (error) => {
				compromisedError = error;
			},
		});
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ELOCKED") {
			return {
				locked: false,
				code: "TOOLING_BUSY",
				message: "Another Firewake process is updating plugins. Try again.",
			};
		}
		throw error;
	}

	try {
		const value = await action({
			getCompromisedError: () => compromisedError,
		});
		return { locked: true, value };
	} finally {
		if (!compromisedError) {
			await release().catch(() => undefined);
		}
	}
}
