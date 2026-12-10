import type { RenderedCommand } from "@firewake/sdk";
import { x } from "tinyexec";

import { createCleanNpmEnv } from "../plugins/npm-env";

export interface TrustPromptRequest {
	packageName: string;
	version: string;
	displayName: string;
	commands: readonly RenderedCommand[];
}

export type TrustPromptCallback = (
	request: TrustPromptRequest,
) => Promise<boolean>;

export interface RunPluginCommandsOptions {
	commands: readonly RenderedCommand[];
	cwd: string;
	inheritStdio?: boolean;
	onCommandStart?: (command: RenderedCommand) => void;
}

export type RunPluginCommandsResult =
	| { success: true }
	| {
			success: false;
			code: "SCAFFOLD_FAILED";
			message: string;
			command: RenderedCommand;
	  };

export function isTrustedPluginPackage(packageName: string): boolean {
	return packageName.startsWith("@firewake/");
}

async function runSingleCommand(
	command: RenderedCommand,
	cwd: string,
	inheritStdio: boolean,
): Promise<{ success: true } | { success: false; message: string }> {
	try {
		const proc = x(command.executable, command.args, {
			inheritEnv: false,
			nodeOptions: {
				cwd,
				env: createCleanNpmEnv({ disableEngineStrict: false }),
				stdio: inheritStdio ? "inherit" : ["ignore", "pipe", "pipe"],
			},
		});
		const output = await proc;

		if (output.exitCode === 0 && proc.signalCode === null) {
			return { success: true };
		}

		const detail = (output.stderr || output.stdout).trim();
		const reason =
			proc.signalCode !== null
				? `terminated by signal ${proc.signalCode}`
				: `exited with status ${output.exitCode ?? 1}`;
		const suffix = detail.length > 0 ? `: ${detail.slice(0, 300)}` : "";

		return {
			success: false,
			message: `Scaffold command "${command.display}" ${reason}${suffix}.`,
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
				message: `Command "${command.executable}" was not found on PATH.`,
			};
		}
		return {
			success: false,
			message:
				error instanceof Error
					? `Failed to execute "${command.display}": ${error.message}`
					: `Failed to execute "${command.display}".`,
		};
	}
}

export async function runPluginCommands(
	options: RunPluginCommandsOptions,
): Promise<RunPluginCommandsResult> {
	const inheritStdio = options.inheritStdio ?? true;

	for (const command of options.commands) {
		options.onCommandStart?.(command);
		const result = await runSingleCommand(command, options.cwd, inheritStdio);
		if (!result.success) {
			return {
				success: false,
				code: "SCAFFOLD_FAILED",
				message: result.message,
				command,
			};
		}
	}

	return { success: true };
}
