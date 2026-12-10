import { devNull } from "node:os";
import {
	type PluginContractIssue,
	type PluginPackageInfo,
	parsePluginPackageJson,
} from "@firewake/sdk";
import { x } from "tinyexec";
import { z } from "zod";

import { createCleanNpmEnv } from "./npm-env";

export type NpmErrorCode =
	| "NPM_NOT_AVAILABLE"
	| "PLUGIN_NOT_FOUND"
	| "PLUGIN_INSTALL_FAILED";

export type NpmCommandResult =
	| { success: true; stdout: string; stderr: string }
	| { success: false; code: NpmErrorCode; message: string; stderr: string };

export interface NpmOptions {
	cwd: string;
	registry?: string;
}

export type FetchPluginManifestResult =
	| { success: true; plugin: PluginPackageInfo }
	| {
			success: false;
			issues: Array<{
				code: NpmErrorCode | PluginContractIssue["code"];
				message: string;
			}>;
	  };

const npmErrorJsonSchema = z.object({
	error: z.object({
		code: z.string().optional(),
		summary: z.string().optional(),
		detail: z.string().optional(),
	}),
});

function resolveRegistry(explicit?: string): string | undefined {
	const value = explicit ?? process.env.FIREWAKE_NPM_REGISTRY;
	const trimmed = value?.trim();
	return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function parseNpmError(
	stdout: string,
	stderr: string,
	exitCode: number,
): { code: NpmErrorCode; message: string } {
	for (const candidate of [stdout, stderr]) {
		const trimmed = candidate.trim();
		if (!trimmed.startsWith("{")) continue;
		try {
			const parsed = npmErrorJsonSchema.safeParse(JSON.parse(trimmed));
			if (parsed.success) {
				const { code, summary, detail } = parsed.data.error;
				const message =
					[summary, detail].filter(Boolean).join(" ").trim() ||
					`npm exited with status ${exitCode}.`;
				return {
					code: code === "E404" ? "PLUGIN_NOT_FOUND" : "PLUGIN_INSTALL_FAILED",
					message,
				};
			}
		} catch {
			// Fall through to plain-text fallback below.
		}
	}

	const raw = (stderr || stdout).trim();
	const lastLine =
		raw
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter((line) => line.length > 0)
			.at(-1) ?? `npm exited with status ${exitCode}.`;

	return {
		code: raw.includes("E404") ? "PLUGIN_NOT_FOUND" : "PLUGIN_INSTALL_FAILED",
		message: lastLine.slice(0, 400),
	};
}

export async function runNpm(
	args: readonly string[],
	options: NpmOptions,
): Promise<NpmCommandResult> {
	const registry = resolveRegistry(options.registry);
	const fullArgs =
		registry !== undefined
			? [...args, "--registry", registry, "--userconfig", devNull]
			: [...args];

	try {
		const result = await x("npm", fullArgs, {
			inheritEnv: false,
			nodeOptions: {
				cwd: options.cwd,
				env: createCleanNpmEnv({ disableEngineStrict: true }),
				stdio: ["ignore", "pipe", "pipe"],
			},
		});

		if (result.exitCode === 0) {
			return { success: true, stdout: result.stdout, stderr: result.stderr };
		}

		const parsedError = parseNpmError(
			result.stdout,
			result.stderr,
			result.exitCode ?? 1,
		);
		return {
			success: false,
			code: parsedError.code,
			message: parsedError.message,
			stderr: result.stderr,
		};
	} catch (error) {
		if (
			error !== null &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return {
				success: false,
				code: "NPM_NOT_AVAILABLE",
				message:
					"npm was not found on PATH. Install Node.js with npm to manage Firewake plugins.",
				stderr: "",
			};
		}
		return {
			success: false,
			code: "PLUGIN_INSTALL_FAILED",
			message:
				error instanceof Error
					? `Failed to start npm: ${error.message}`
					: "Failed to start npm.",
			stderr: "",
		};
	}
}

export async function fetchPluginManifest(
	spec: string,
	options: NpmOptions,
): Promise<FetchPluginManifestResult> {
	const viewed = await runNpm(["view", spec, "--json"], options);
	if (!viewed.success) {
		return {
			success: false,
			issues: [{ code: viewed.code, message: viewed.message }],
		};
	}

	let raw: unknown;
	try {
		const parsed = JSON.parse(viewed.stdout.trim()) as unknown;
		raw = Array.isArray(parsed) ? parsed.at(-1) : parsed;
	} catch (error) {
		return {
			success: false,
			issues: [
				{
					code: "PLUGIN_INVALID",
					message:
						error instanceof Error
							? `Could not parse npm registry metadata for "${spec}": ${error.message}`
							: `Could not parse npm registry metadata for "${spec}".`,
				},
			],
		};
	}

	const validated = parsePluginPackageJson(raw);
	if (!validated.success) {
		return {
			success: false,
			issues: validated.issues.map((issue) => ({
				code: issue.code,
				message: issue.message,
			})),
		};
	}

	return { success: true, plugin: validated.plugin };
}

export function npmInstallPackages(
	cwd: string,
	specs: readonly string[],
	registry?: string,
): Promise<NpmCommandResult> {
	return runNpm(
		[
			"install",
			"--json",
			"--save-exact",
			"--ignore-scripts",
			"--no-audit",
			"--no-fund",
			...specs,
		],
		{ cwd, ...(registry !== undefined ? { registry } : {}) },
	);
}

export function npmInstallFromManifest(
	cwd: string,
	registry?: string,
): Promise<NpmCommandResult> {
	return runNpm(
		["install", "--json", "--ignore-scripts", "--no-audit", "--no-fund"],
		{ cwd, ...(registry !== undefined ? { registry } : {}) },
	);
}

export function npmCi(
	cwd: string,
	registry?: string,
): Promise<NpmCommandResult> {
	return runNpm(
		["ci", "--json", "--ignore-scripts", "--no-audit", "--no-fund"],
		{ cwd, ...(registry !== undefined ? { registry } : {}) },
	);
}

export function npmUninstallPackages(
	cwd: string,
	packageNames: readonly string[],
): Promise<NpmCommandResult> {
	return runNpm(
		[
			"uninstall",
			"--json",
			"--ignore-scripts",
			"--no-audit",
			"--no-fund",
			...packageNames,
		],
		{ cwd },
	);
}
