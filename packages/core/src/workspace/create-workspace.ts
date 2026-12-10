import { lstat, mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
	type PackageManager,
	type PluginPackageInfo,
	type RenderedCommand,
	renderPluginCommands,
	resolveNewCommands,
} from "@firewake/sdk";
import { stringify } from "yaml";

import { detectPackageManager } from "../commands/package-manager";
import {
	isTrustedPluginPackage,
	runPluginCommands,
	type TrustPromptCallback,
} from "../commands/run";
import { fetchPluginManifest, npmInstallPackages } from "../plugins/npm";
import { ensureToolingFiles } from "../plugins/project-tooling";
import { resolvePluginSpec } from "../plugins/resolve-spec";
import { type LoadedWorkspace, loadWorkspace } from "./load-workspace";
import { type WorkspaceConfig, workspaceSchema } from "./workspace.schema";
import {
	workspaceConfigDirectory,
	workspaceConfigPath,
} from "./workspace-paths";

export type CreateWorkspaceIssueCode =
	| "DIRECTORY_EXISTS"
	| "INVALID_NAME"
	| "WRITE_FAILED"
	| "PLUGIN_NOT_FOUND"
	| "PLUGIN_INSTALL_FAILED"
	| "PLUGIN_INVALID"
	| "PLUGIN_INCOMPATIBLE"
	| "PLUGIN_UNTRUSTED"
	| "NPM_NOT_AVAILABLE"
	| "SCAFFOLD_FAILED"
	| "SCAFFOLD_DID_NOT_CREATE_DIRECTORY";

export interface CreateWorkspaceIssue {
	code: CreateWorkspaceIssueCode;
	message: string;
}

export type CreateWorkspaceStage =
	| "installing-plugin"
	| "scaffolding"
	| "finalizing";

export type CreateWorkspaceResult =
	| {
			success: true;
			workspace: LoadedWorkspace;
			plugin?: PluginPackageInfo;
			scaffolded: boolean;
	  }
	| {
			success: false;
			rootDirectory: string;
			issues: CreateWorkspaceIssue[];
	  };

export interface CreateWorkspaceOptions {
	name: string;
	parentDirectory: string;
	type?: string;
	registry?: string;
	packageManager?: PackageManager;
	noScaffold?: boolean;
	trustAll?: boolean;
	confirmTrust?: TrustPromptCallback;
	onStage?: (stage: CreateWorkspaceStage) => void;
	onCommandStart?: (command: RenderedCommand) => void;
	inheritStdio?: boolean;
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
		if (hasCode(error, "ENOENT")) return false;
		throw error;
	}
}

export async function createWorkspace(
	options: CreateWorkspaceOptions,
): Promise<CreateWorkspaceResult> {
	const name = options.name.trim();
	const parentDirectory = resolve(options.parentDirectory);
	const rootDirectory = join(parentDirectory, name);

	const baseParsed = workspaceSchema.safeParse({ schemaVersion: 1, name });
	if (!baseParsed.success) {
		return {
			success: false,
			rootDirectory,
			issues: [
				{
					code: "INVALID_NAME",
					message:
						baseParsed.error.issues[0]?.message ??
						"Name is not a valid workspace name.",
				},
			],
		};
	}

	const rawType = options.type?.trim();
	const resolvedSpec =
		rawType !== undefined && rawType.length > 0
			? resolvePluginSpec(rawType)
			: undefined;

	if (resolvedSpec !== undefined && !resolvedSpec.success) {
		return { success: false, rootDirectory, issues: [resolvedSpec.issue] };
	}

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

	let plugin: PluginPackageInfo | undefined;
	let commandsToRun: readonly RenderedCommand[] | undefined;

	if (resolvedSpec !== undefined) {
		options.onStage?.("installing-plugin");
		const fetched = await fetchPluginManifest(resolvedSpec.resolved.spec, {
			cwd: parentDirectory,
			...(options.registry !== undefined ? { registry: options.registry } : {}),
		});
		if (!fetched.success) {
			return { success: false, rootDirectory, issues: fetched.issues };
		}

		plugin = fetched.plugin;
		if (plugin.manifest.kind !== "project-type") {
			return {
				success: false,
				rootDirectory,
				issues: [
					{
						code: "PLUGIN_INVALID",
						message: `Plugin "${plugin.packageName}" has kind "${plugin.manifest.kind}", but workspace creation requires a "project-type" plugin.`,
					},
				],
			};
		}

		if (!options.noScaffold) {
			const packageManager = await detectPackageManager(
				options.packageManager,
				parentDirectory,
			);
			const commandSpecs = resolveNewCommands(plugin.manifest, packageManager);
			if (commandSpecs === undefined) {
				return {
					success: false,
					rootDirectory,
					issues: [
						{
							code: "PLUGIN_INVALID",
							message: `Project-type plugin "${plugin.packageName}" does not declare "firewake.commands.new.default". Pass --no-scaffold to create the workspace configuration without scaffolding.`,
						},
					],
				};
			}

			const rendered = renderPluginCommands(commandSpecs, {
				projectName: name,
				projectDir: rootDirectory,
				packageManager,
			});
			if (!rendered.success) {
				return {
					success: false,
					rootDirectory,
					issues: rendered.issues.map((issue) => ({
						code: "PLUGIN_INVALID" as const,
						message: issue.message,
					})),
				};
			}

			if (!options.trustAll && !isTrustedPluginPackage(plugin.packageName)) {
				if (options.confirmTrust === undefined) {
					return {
						success: false,
						rootDirectory,
						issues: [
							{
								code: "PLUGIN_UNTRUSTED",
								message: `Plugin "${plugin.packageName}" is not automatically trusted to execute scaffold commands. Re-run interactively or pass --yes.`,
							},
						],
					};
				}

				let trusted = false;
				try {
					trusted = await options.confirmTrust({
						packageName: plugin.packageName,
						version: plugin.version,
						displayName: plugin.manifest.displayName,
						commands: rendered.commands,
					});
				} catch {
					trusted = false;
				}

				if (!trusted) {
					return {
						success: false,
						rootDirectory,
						issues: [
							{
								code: "PLUGIN_UNTRUSTED",
								message: `Aborted: plugin "${plugin.packageName}" was not trusted to execute scaffold commands.`,
							},
						],
					};
				}
			}

			commandsToRun = rendered.commands;
		}
	}

	const config: WorkspaceConfig = {
		schemaVersion: 1,
		name,
		...(plugin !== undefined ? { type: plugin.packageName } : {}),
	};
	const validatedConfig = workspaceSchema.safeParse(config);
	if (!validatedConfig.success) {
		return {
			success: false,
			rootDirectory,
			issues: [
				{
					code: "PLUGIN_INVALID",
					message:
						validatedConfig.error.issues[0]?.message ??
						"Workspace configuration is invalid.",
				},
			],
		};
	}

	let ownsRootDirectory = false;
	const failAndCleanup = async (
		issues: CreateWorkspaceIssue[],
	): Promise<CreateWorkspaceResult> => {
		if (ownsRootDirectory) {
			await rm(rootDirectory, { force: true, recursive: true }).catch(
				() => undefined,
			);
		}
		return { success: false, rootDirectory, issues };
	};

	try {
		let scaffolded = false;

		if (commandsToRun !== undefined) {
			if (await pathExists(rootDirectory)) {
				return await failAndCleanup([
					{
						code: "DIRECTORY_EXISTS",
						message: `A file or directory already exists at ${rootDirectory}.`,
					},
				]);
			}

			options.onStage?.("scaffolding");
			ownsRootDirectory = true;
			const runResult = await runPluginCommands({
				commands: commandsToRun,
				cwd: parentDirectory,
				...(options.inheritStdio !== undefined
					? { inheritStdio: options.inheritStdio }
					: {}),
				...(options.onCommandStart !== undefined
					? { onCommandStart: options.onCommandStart }
					: {}),
			});
			if (!runResult.success) {
				return await failAndCleanup([
					{ code: runResult.code, message: runResult.message },
				]);
			}

			let rootStats: Awaited<ReturnType<typeof lstat>> | undefined;
			try {
				rootStats = await lstat(rootDirectory);
			} catch {
				rootStats = undefined;
			}
			if (!rootStats?.isDirectory()) {
				ownsRootDirectory = false;
				return await failAndCleanup([
					{
						code: "SCAFFOLD_DID_NOT_CREATE_DIRECTORY",
						message: `Scaffold command completed, but did not create expected directory ${rootDirectory}.`,
					},
				]);
			}

			if (await pathExists(workspaceConfigDirectory(rootDirectory))) {
				return await failAndCleanup([
					{
						code: "SCAFFOLD_FAILED",
						message: `Scaffold command created a "firewake" directory inside ${rootDirectory}, which conflicts with Firewake configuration.`,
					},
				]);
			}

			scaffolded = true;
		} else {
			try {
				await mkdir(rootDirectory);
			} catch (error) {
				if (hasCode(error, "EEXIST")) {
					return await failAndCleanup([
						{
							code: "DIRECTORY_EXISTS",
							message: `A file or directory already exists at ${rootDirectory}.`,
						},
					]);
				}
				throw error;
			}
			ownsRootDirectory = true;
		}

		options.onStage?.("finalizing");
		const configDir = workspaceConfigDirectory(rootDirectory);
		await mkdir(configDir);
		await writeFile(
			workspaceConfigPath(rootDirectory),
			stringify(validatedConfig.data),
			"utf8",
		);

		if (plugin !== undefined) {
			await ensureToolingFiles(rootDirectory);
			const installResult = await npmInstallPackages(
				configDir,
				[`${plugin.packageName}@${plugin.version}`],
				options.registry,
			);
			if (!installResult.success) {
				return await failAndCleanup([
					{ code: installResult.code, message: installResult.message },
				]);
			}
		}

		const loaded = await loadWorkspace(rootDirectory);
		if (!loaded.success) {
			return await failAndCleanup(
				loaded.issues.map((issue) => ({
					code: "WRITE_FAILED" as const,
					message: `Created workspace failed self-check: ${issue.message}`,
				})),
			);
		}

		return {
			success: true,
			workspace: loaded.workspace,
			...(plugin !== undefined ? { plugin } : {}),
			scaffolded,
		};
	} catch (error) {
		return await failAndCleanup([
			{
				code: "WRITE_FAILED",
				message:
					error instanceof Error
						? error.message
						: `Could not create workspace at ${rootDirectory}.`,
			},
		]);
	}
}
