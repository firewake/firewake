import { lstat, mkdir, rm, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import {
	PLUGIN_VERSION,
	type PluginKind,
	type PluginPackageInfo,
	parsePluginPackageJson,
} from "./contract";

export interface CreatePluginScaffoldOptions {
	name?: string;
	id?: string;
	kind?: PluginKind;
	displayName?: string;
	description?: string;
}

export interface CreatePluginScaffoldIssue {
	code: "DIRECTORY_EXISTS" | "INVALID_OPTION" | "WRITE_FAILED";
	message: string;
}

export type CreatePluginScaffoldResult =
	| {
			success: true;
			directory: string;
			files: string[];
			plugin: PluginPackageInfo;
	  }
	| {
			success: false;
			directory: string;
			issues: CreatePluginScaffoldIssue[];
	  };

function deriveIdFromPackageName(packageName: string): string {
	const unscoped = packageName.includes("/")
		? (packageName.split("/").pop() ?? packageName)
		: packageName;
	return unscoped
		.replace(/^firewake-plugin-/, "")
		.replace(/^plugin-/, "")
		.toLowerCase()
		.replace(/[^a-z0-9-]/g, "-");
}

function toDisplayName(id: string): string {
	return id
		.split("-")
		.filter((part) => part.length > 0)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ");
}

async function pathExists(path: string): Promise<boolean> {
	try {
		await lstat(path);
		return true;
	} catch (error) {
		if (
			error !== null &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return false;
		}
		throw error;
	}
}

export async function createPluginScaffold(
	targetDirectory: string,
	options: CreatePluginScaffoldOptions = {},
): Promise<CreatePluginScaffoldResult> {
	const directory = resolve(targetDirectory);
	const kind: PluginKind = options.kind ?? "project-type";
	const packageName = (options.name ?? basename(directory)).trim();
	const id = (options.id ?? deriveIdFromPackageName(packageName)).trim();
	const displayName = (options.displayName ?? toDisplayName(id)).trim();
	const description =
		options.description?.trim() ??
		(kind === "project-type"
			? `${displayName} project type plugin for Firewake`
			: `${displayName} integration plugin for Firewake`);

	const packageJsonObject = {
		name: packageName,
		version: "0.1.0",
		description,
		license: "MIT",
		files: ["README.md"],
		scripts: {
			check: "firewake plugin check",
		},
		firewake: {
			pluginVersion: PLUGIN_VERSION,
			id,
			kind,
			displayName,
			description,
			...(kind === "project-type"
				? {
						commands: {
							new: {
								default: [
									[
										"node",
										"-e",
										"console.log(process.argv[1])",
										"Replace firewake.commands.new.default to scaffold {{projectName}}",
									],
								],
							},
						},
					}
				: {}),
		},
	};

	const parsed = parsePluginPackageJson(packageJsonObject);
	if (!parsed.success) {
		return {
			success: false,
			directory,
			issues: parsed.issues.map((issue) => ({
				code: "INVALID_OPTION",
				message: issue.message,
			})),
		};
	}

	try {
		if (await pathExists(directory)) {
			return {
				success: false,
				directory,
				issues: [
					{
						code: "DIRECTORY_EXISTS",
						message: `A file or directory already exists at ${directory}.`,
					},
				],
			};
		}
	} catch {
		return {
			success: false,
			directory,
			issues: [
				{
					code: "WRITE_FAILED",
					message: `Could not access target location at ${directory}.`,
				},
			],
		};
	}

	const readme = [
		`# ${packageName}`,
		"",
		description,
		"",
		"## Development",
		"",
		"Validate this plugin package with:",
		"",
		"```sh",
		"firewake plugin check",
		"```",
		"",
	].join("\n");

	try {
		await mkdir(directory, { recursive: true });
		await writeFile(
			join(directory, "package.json"),
			`${JSON.stringify(packageJsonObject, null, "\t")}\n`,
			"utf8",
		);
		await writeFile(join(directory, "README.md"), readme, "utf8");
	} catch {
		await rm(directory, { force: true, recursive: true }).catch(
			() => undefined,
		);
		return {
			success: false,
			directory,
			issues: [
				{
					code: "WRITE_FAILED",
					message: `Could not create plugin scaffold at ${directory}.`,
				},
			],
		};
	}

	return {
		success: true,
		directory,
		files: ["package.json", "README.md"],
		plugin: parsed.plugin,
	};
}
