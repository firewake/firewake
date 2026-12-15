import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type PluginPackageInfo, readPluginPackage } from "@firewake/sdk";

import {
	installedPluginDirectory,
	isPluginInstalled,
	readToolingDependencies,
} from "./project-tooling";

/**
 * Dependencies in firewake/package.json without a `firewake` block are ignored
 * (e.g. accidental self-links). Packages that declare `firewake` but fail
 * validation remain `invalid`.
 */
async function declaresFirewakeBlock(pluginDir: string): Promise<boolean> {
	try {
		const raw = await readFile(join(pluginDir, "package.json"), "utf8");
		const parsed: unknown = JSON.parse(raw);
		return (
			parsed !== null &&
			typeof parsed === "object" &&
			!Array.isArray(parsed) &&
			Object.hasOwn(parsed, "firewake")
		);
	} catch {
		return true;
	}
}

export type MissingPluginEntry = {
	status: "missing";
	packageName: string;
	declaredVersion: string;
};

export type InvalidPluginEntry = {
	status: "invalid";
	packageName: string;
	declaredVersion: string;
	message: string;
};

export type InstalledPluginEntry = {
	status: "installed";
	packageName: string;
	declaredVersion: string;
	pluginDir: string;
	info: PluginPackageInfo;
};

export type ScannedPluginEntry =
	| MissingPluginEntry
	| InvalidPluginEntry
	| InstalledPluginEntry;

export type PluginScanResult =
	| {
			success: true;
			dependencies: Record<string, string>;
			entries: ScannedPluginEntry[];
			installed: InstalledPluginEntry[];
			/** pluginId → package names that share it */
			duplicateIds: ReadonlyMap<string, readonly string[]>;
	  }
	| { success: false; message: string };

export interface ScanInstalledPluginsOptions {
	/** When set, sorts this package name first (active project type). */
	activeTypeFirst?: string;
}

function sortPackageNames(
	names: readonly string[],
	activeTypeFirst: string | undefined,
): string[] {
	return [...names].sort((left, right) => {
		if (activeTypeFirst !== undefined) {
			if (left === activeTypeFirst) return -1;
			if (right === activeTypeFirst) return 1;
		}
		return left.localeCompare(right, "en");
	});
}

function collectDuplicateIds(
	installed: readonly InstalledPluginEntry[],
): Map<string, string[]> {
	const byId = new Map<string, string[]>();
	for (const entry of installed) {
		const id = entry.info.manifest.id;
		const existing = byId.get(id);
		if (existing === undefined) {
			byId.set(id, [entry.packageName]);
		} else {
			existing.push(entry.packageName);
		}
	}

	const duplicates = new Map<string, string[]>();
	for (const [id, packages] of byId) {
		if (packages.length > 1) {
			duplicates.set(id, packages);
		}
	}
	return duplicates;
}

/**
 * Single scan of firewake/package.json dependencies → installed plugin packages.
 * Used by listPlugins, generation planning, and plugin-config writes.
 */
export async function scanInstalledPlugins(
	rootDirectory: string,
	options: ScanInstalledPluginsOptions = {},
): Promise<PluginScanResult> {
	const root = resolve(rootDirectory);
	const tooling = await readToolingDependencies(root);
	if (!tooling.success) {
		return { success: false, message: tooling.message };
	}

	const packageNames = sortPackageNames(
		Object.keys(tooling.dependencies),
		options.activeTypeFirst,
	);

	const entries: ScannedPluginEntry[] = [];
	const installed: InstalledPluginEntry[] = [];

	for (const packageName of packageNames) {
		const declaredVersion = tooling.dependencies[packageName] ?? "";

		if (!(await isPluginInstalled(root, packageName))) {
			entries.push({
				status: "missing",
				packageName,
				declaredVersion,
			});
			continue;
		}

		const pluginDir = installedPluginDirectory(root, packageName);
		if (!(await declaresFirewakeBlock(pluginDir))) {
			continue;
		}

		const pkg = await readPluginPackage(pluginDir);
		if (!pkg.success) {
			entries.push({
				status: "invalid",
				packageName,
				declaredVersion,
				message: pkg.issues.map((issue) => issue.message).join(" "),
			});
			continue;
		}

		const entry: InstalledPluginEntry = {
			status: "installed",
			packageName,
			declaredVersion,
			pluginDir,
			info: pkg.plugin,
		};
		entries.push(entry);
		installed.push(entry);
	}

	return {
		success: true,
		dependencies: tooling.dependencies,
		entries,
		installed,
		duplicateIds: collectDuplicateIds(installed),
	};
}

export function findInstalledPluginById(
	scan: Extract<PluginScanResult, { success: true }>,
	pluginId: string,
):
	| { success: true; entry: InstalledPluginEntry }
	| { success: false; reason: "not_found" | "duplicate"; message: string } {
	const duplicates = scan.duplicateIds.get(pluginId);
	if (duplicates !== undefined) {
		return {
			success: false,
			reason: "duplicate",
			message: `Plugin id "${pluginId}" is declared by multiple packages: ${duplicates.join(", ")}.`,
		};
	}

	const entry = scan.installed.find(
		(plugin) => plugin.info.manifest.id === pluginId,
	);
	if (entry === undefined) {
		return {
			success: false,
			reason: "not_found",
			message: `Plugin "${pluginId}" is not installed in this workspace.`,
		};
	}

	return { success: true, entry };
}
