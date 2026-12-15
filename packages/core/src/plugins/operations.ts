import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import {
	type PluginConfigContract,
	type PluginKind,
	type PluginPackageInfo,
	readPluginPackage,
} from "@firewake/sdk";

import {
	type LoadedWorkspace,
	loadWorkspace,
	readWorkspaceSnapshot,
	type WorkspaceIssue,
} from "../workspace/load-workspace";
import { updateWorkspace } from "../workspace/update-workspace";
import {
	workspaceConfigDirectory,
	workspaceGitignorePath,
	workspaceNodeModulesDirectory,
	workspacePackageJsonPath,
	workspacePackageLockPath,
} from "../workspace/workspace-paths";
import {
	fetchPluginManifest,
	npmInstallPackages,
	npmUninstallPackages,
} from "./npm";
import {
	ensureToolingFiles,
	installedPluginDirectory,
	isPluginInstalled,
	readToolingDependencies,
	syncToolingNodeModules,
	type ToolingLockContext,
	withToolingLock,
} from "./project-tooling";
import { resolvePluginSpec } from "./resolve-spec";
import { scanInstalledPlugins } from "./scan-plugins";

export type PluginOperationIssueCode =
	| WorkspaceIssue["code"]
	| "PLUGIN_NOT_FOUND"
	| "PLUGIN_INSTALL_FAILED"
	| "PLUGIN_INVALID"
	| "PLUGIN_INCOMPATIBLE"
	| "PLUGIN_NOT_INSTALLED"
	| "PROJECT_TYPE_IMMUTABLE"
	| "TOOLING_BUSY"
	| "NPM_NOT_AVAILABLE";

export interface PluginOperationIssue {
	code: PluginOperationIssueCode;
	message: string;
}

export interface WorkspacePluginEntry {
	packageName: string;
	declaredVersion: string;
	installed: boolean;
	isActiveType: boolean;
	installedVersion?: string;
	id?: string;
	kind?: PluginKind;
	displayName?: string;
	description?: string;
	config?: PluginConfigContract;
	invalidMessage?: string;
}

export type ListPluginsResult =
	| {
			success: true;
			activeType?: string;
			plugins: WorkspacePluginEntry[];
			needsInstall: boolean;
	  }
	| { success: false; issues: PluginOperationIssue[] };

export interface AddPluginOptions {
	rootDirectory: string;
	spec: string;
	registry?: string;
}

export type AddPluginResult =
	| { success: true; plugin: PluginPackageInfo; declaredVersion: string }
	| { success: false; issues: PluginOperationIssue[] };

export interface RemovePluginOptions {
	rootDirectory: string;
	plugin: string;
}

export type RemovePluginResult =
	| { success: true; packageName: string }
	| { success: false; issues: PluginOperationIssue[] };

export interface UpdatePluginOptions {
	rootDirectory: string;
	plugin?: string;
	to?: string;
	registry?: string;
}

export interface UpdatedPluginSummary {
	packageName: string;
	previousVersion: string;
	declaredVersion: string;
	installedVersion: string;
}

export type UpdatePluginResult =
	| { success: true; updated: UpdatedPluginSummary[] }
	| { success: false; issues: PluginOperationIssue[] };

export interface InstallPluginsOptions {
	rootDirectory: string;
	registry?: string;
}

export type InstallPluginsResult =
	| { success: true; installedCount: number }
	| { success: false; issues: PluginOperationIssue[] };

type OperationFailure = { success: false; issues: PluginOperationIssue[] };

function fail(
	code: PluginOperationIssueCode,
	message: string,
): OperationFailure {
	return { success: false, issues: [{ code, message }] };
}

async function withWorkspaceTooling<
	T extends { success: true } | OperationFailure,
>(
	rootDirectory: string,
	action: (ctx: {
		root: string;
		workspace: LoadedWorkspace;
		tooling: { exists: boolean; dependencies: Record<string, string> };
		lockContext: ToolingLockContext;
	}) => Promise<T>,
): Promise<T | OperationFailure> {
	const root = resolve(rootDirectory);
	const loaded = await loadWorkspace(root);
	if (!loaded.success) return { success: false, issues: loaded.issues };

	const locked = await withToolingLock(
		root,
		async (lockContext): Promise<T | OperationFailure> => {
			const tooling = await readToolingDependencies(root);
			if (!tooling.success) return fail("PLUGIN_INVALID", tooling.message);
			if (lockContext.getCompromisedError() !== undefined) {
				return fail(
					"TOOLING_BUSY",
					"Another Firewake process is updating plugins. Try again.",
				);
			}
			return action({
				root,
				workspace: loaded.workspace,
				tooling,
				lockContext,
			});
		},
	);

	return locked.locked ? locked.value : fail(locked.code, locked.message);
}

async function resolveDeclaredPluginName(
	rootDirectory: string,
	dependencies: Record<string, string>,
	identifier: string,
): Promise<string | undefined> {
	const trimmed = identifier.trim();
	if (Object.hasOwn(dependencies, trimmed)) return trimmed;

	for (const packageName of Object.keys(dependencies)) {
		if (!(await isPluginInstalled(rootDirectory, packageName))) continue;
		const pkg = await readPluginPackage(
			installedPluginDirectory(rootDirectory, packageName),
		);
		if (pkg.success && pkg.plugin.manifest.id === trimmed) {
			return packageName;
		}
	}

	return undefined;
}

export async function listPlugins(
	rootDirectory: string,
): Promise<ListPluginsResult> {
	const root = resolve(rootDirectory);
	const loaded = await loadWorkspace(root);
	if (!loaded.success) return { success: false, issues: loaded.issues };

	const activeType = loaded.workspace.config.type;
	const scan = await scanInstalledPlugins(root, {
		...(activeType !== undefined ? { activeTypeFirst: activeType } : {}),
	});
	if (!scan.success) return fail("PLUGIN_INVALID", scan.message);

	const entries: WorkspacePluginEntry[] = [];
	let needsInstall = false;

	for (const entry of scan.entries) {
		const isActiveType = activeType === entry.packageName;

		if (entry.status === "missing") {
			needsInstall = true;
			entries.push({
				packageName: entry.packageName,
				declaredVersion: entry.declaredVersion,
				installed: false,
				isActiveType,
			});
			continue;
		}

		if (entry.status === "invalid") {
			entries.push({
				packageName: entry.packageName,
				declaredVersion: entry.declaredVersion,
				installed: true,
				isActiveType,
				invalidMessage: entry.message,
			});
			continue;
		}

		const pluginId = entry.info.manifest.id;
		const duplicatePackages = scan.duplicateIds.get(pluginId);
		const invalidMessage =
			duplicatePackages !== undefined
				? `Duplicate plugin id "${pluginId}" also declared by: ${duplicatePackages
						.filter((name) => name !== entry.packageName)
						.join(", ")}.`
				: undefined;

		entries.push({
			packageName: entry.packageName,
			declaredVersion: entry.declaredVersion,
			installed: true,
			isActiveType,
			installedVersion: entry.info.version,
			id: pluginId,
			kind: entry.info.manifest.kind,
			displayName: entry.info.manifest.displayName,
			...(entry.info.manifest.description !== undefined
				? { description: entry.info.manifest.description }
				: {}),
			...(entry.info.manifest.config !== undefined
				? { config: entry.info.manifest.config }
				: {}),
			...(invalidMessage !== undefined ? { invalidMessage } : {}),
		});
	}

	return {
		success: true,
		...(activeType !== undefined ? { activeType } : {}),
		plugins: entries,
		needsInstall,
	};
}

export async function addPlugin(
	options: AddPluginOptions,
): Promise<AddPluginResult> {
	const root = resolve(options.rootDirectory);
	const loaded = await loadWorkspace(root);
	if (!loaded.success) return { success: false, issues: loaded.issues };

	const resolved = resolvePluginSpec(options.spec);
	if (!resolved.success) return { success: false, issues: [resolved.issue] };

	if (loaded.workspace.config.type === resolved.resolved.packageName) {
		return fail(
			"PROJECT_TYPE_IMMUTABLE",
			`Plugin "${resolved.resolved.packageName}" is the active project-type plugin and cannot be overwritten via \`plugin add\`. Use \`firewake plugin update\` to upgrade it.`,
		);
	}

	// Validate plugin manifest from registry BEFORE acquiring lock or touching files.
	const fetched = await fetchPluginManifest(resolved.resolved.spec, {
		cwd: root,
		...(options.registry !== undefined ? { registry: options.registry } : {}),
	});
	if (!fetched.success) return { success: false, issues: fetched.issues };

	const { plugin } = fetched;
	if (plugin.manifest.kind === "project-type") {
		return fail(
			"PROJECT_TYPE_IMMUTABLE",
			`Plugin "${plugin.packageName}" is a project-type plugin and cannot be added to an existing workspace. Choose the project type when creating a workspace with \`firewake new\`.`,
		);
	}

	return withWorkspaceTooling<AddPluginResult>(root, async ({ tooling }) => {
		const hadTooling = tooling.exists;
		await ensureToolingFiles(root);

		const installResult = await npmInstallPackages(
			workspaceConfigDirectory(root),
			[`${plugin.packageName}@${plugin.version}`],
			options.registry,
		);
		if (!installResult.success) {
			if (!hadTooling) {
				await Promise.all([
					rm(workspacePackageJsonPath(root), { force: true }).catch(
						() => undefined,
					),
					rm(workspacePackageLockPath(root), { force: true }).catch(
						() => undefined,
					),
					rm(workspaceGitignorePath(root), { force: true }).catch(
						() => undefined,
					),
					rm(workspaceNodeModulesDirectory(root), {
						force: true,
						recursive: true,
					}).catch(() => undefined),
				]);
			}
			return fail(installResult.code, installResult.message);
		}

		return { success: true, plugin, declaredVersion: plugin.version };
	});
}

export async function removePlugin(
	options: RemovePluginOptions,
): Promise<RemovePluginResult> {
	return withWorkspaceTooling<RemovePluginResult>(
		options.rootDirectory,
		async ({ root, workspace, tooling }) => {
			const packageName = await resolveDeclaredPluginName(
				root,
				tooling.dependencies,
				options.plugin,
			);
			if (packageName === undefined) {
				return fail(
					"PLUGIN_NOT_FOUND",
					`Plugin "${options.plugin}" is not configured in this workspace.`,
				);
			}

			if (workspace.config.type === packageName) {
				return fail(
					"PROJECT_TYPE_IMMUTABLE",
					`Cannot remove the active project-type plugin "${packageName}". The project type is fixed after workspace creation.`,
				);
			}

			let pluginId: string | undefined;
			if (await isPluginInstalled(root, packageName)) {
				const pkg = await readPluginPackage(
					installedPluginDirectory(root, packageName),
				);
				if (pkg.success) {
					pluginId = pkg.plugin.manifest.id;
				}
			}

			const uninstallResult = await npmUninstallPackages(
				workspaceConfigDirectory(root),
				[packageName],
			);
			if (!uninstallResult.success) {
				return fail(uninstallResult.code, uninstallResult.message);
			}

			if (
				pluginId !== undefined &&
				workspace.config.plugins?.[pluginId] !== undefined
			) {
				const snapshot = await readWorkspaceSnapshot(root);
				if (snapshot.success) {
					await updateWorkspace({
						rootDirectory: root,
						revision: snapshot.revision,
						patch: [
							{
								path: ["plugins", pluginId],
								delete: true,
								pruneEmptyParent: true,
							},
						],
					});
				}
			}

			return { success: true, packageName };
		},
	);
}

export async function updatePlugin(
	options: UpdatePluginOptions,
): Promise<UpdatePluginResult> {
	const root = resolve(options.rootDirectory);
	const loaded = await loadWorkspace(root);
	if (!loaded.success) return { success: false, issues: loaded.issues };

	if (options.to !== undefined && options.plugin === undefined) {
		return fail("PLUGIN_INVALID", "Specify a plugin name when using --to.");
	}

	const tooling = await readToolingDependencies(root);
	if (!tooling.success) return fail("PLUGIN_INVALID", tooling.message);

	const allNames = Object.keys(tooling.dependencies);
	if (allNames.length === 0) return { success: true, updated: [] };

	const requested: Array<{ packageName: string; spec: string }> = [];

	if (options.plugin !== undefined) {
		const targetName = await resolveDeclaredPluginName(
			root,
			tooling.dependencies,
			options.plugin,
		);
		if (targetName === undefined) {
			return fail(
				"PLUGIN_NOT_FOUND",
				`Plugin "${options.plugin}" is not configured in this workspace.`,
			);
		}

		if (options.to !== undefined) {
			const resolvedTo = resolvePluginSpec(options.to);
			if (!resolvedTo.success) {
				return { success: false, issues: [resolvedTo.issue] };
			}
			if (resolvedTo.resolved.packageName !== targetName) {
				return fail(
					loaded.workspace.config.type === targetName
						? "PROJECT_TYPE_IMMUTABLE"
						: "PLUGIN_INVALID",
					`Cannot update "${targetName}" to a different package "${resolvedTo.resolved.packageName}".`,
				);
			}
			requested.push({
				packageName: targetName,
				spec: resolvedTo.resolved.spec,
			});
		} else {
			requested.push({
				packageName: targetName,
				spec: `${targetName}@latest`,
			});
		}
	} else {
		for (const name of allNames) {
			requested.push({ packageName: name, spec: `${name}@latest` });
		}
	}

	// Validate every target manifest from registry BEFORE acquiring lock or touching files.
	const validated: Array<{
		packageName: string;
		previousVersion: string;
		plugin: PluginPackageInfo;
	}> = [];

	for (const target of requested) {
		const fetched = await fetchPluginManifest(target.spec, {
			cwd: root,
			...(options.registry !== undefined ? { registry: options.registry } : {}),
		});
		if (!fetched.success) return { success: false, issues: fetched.issues };

		const expectedKind: PluginKind =
			loaded.workspace.config.type === target.packageName
				? "project-type"
				: "integration";
		if (fetched.plugin.manifest.kind !== expectedKind) {
			return fail(
				"PLUGIN_INVALID",
				`Updated plugin "${target.packageName}" changed kind to "${fetched.plugin.manifest.kind}" (expected "${expectedKind}").`,
			);
		}

		validated.push({
			packageName: target.packageName,
			previousVersion: tooling.dependencies[target.packageName] ?? "",
			plugin: fetched.plugin,
		});
	}

	return withWorkspaceTooling<UpdatePluginResult>(root, async () => {
		const installResult = await npmInstallPackages(
			workspaceConfigDirectory(root),
			validated.map((item) => `${item.packageName}@${item.plugin.version}`),
			options.registry,
		);
		if (!installResult.success) {
			return fail(installResult.code, installResult.message);
		}

		return {
			success: true,
			updated: validated.map((item) => ({
				packageName: item.packageName,
				previousVersion: item.previousVersion,
				declaredVersion: item.plugin.version,
				installedVersion: item.plugin.version,
			})),
		};
	});
}

export async function installPlugins(
	options: InstallPluginsOptions,
): Promise<InstallPluginsResult> {
	return withWorkspaceTooling<InstallPluginsResult>(
		options.rootDirectory,
		async ({ root, tooling }) => {
			const dependencyCount = Object.keys(tooling.dependencies).length;
			if (!tooling.exists || dependencyCount === 0) {
				return { success: true, installedCount: 0 };
			}

			await ensureToolingFiles(root);
			const result = await syncToolingNodeModules(root, options.registry);
			if (!result.success) return fail(result.code, result.message);

			return { success: true, installedCount: dependencyCount };
		},
	);
}
