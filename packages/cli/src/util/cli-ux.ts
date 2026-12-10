import { type Command, ux } from "@oclif/core";
import pc from "picocolors";

export function isInteractive(): boolean {
	return (
		Boolean(process.stdout.isTTY && process.stderr.isTTY) &&
		!process.env.CI &&
		process.env.TERM !== "dumb" &&
		process.env.TERM !== "emacs-color"
	);
}

export function canPrompt(): boolean {
	return isInteractive() && Boolean(process.stdin.isTTY);
}

function colors() {
	return pc.createColors(
		isInteractive() && !("NO_COLOR" in process.env) && pc.isColorSupported,
	);
}

export function section(command: Command, title: string): void {
	command.log("");
	command.log(colors().cyan(title));
	if (!isInteractive()) command.log("-".repeat(title.length));
}

export function info(command: Command, message: string): void {
	command.log(`${isInteractive() ? colors().blue("i") : "[INFO]"} ${message}`);
}

export function success(command: Command, message: string): void {
	command.log(`${isInteractive() ? colors().green("√") : "[OK]"} ${message}`);
}

export function warn(command: Command, message: string): void {
	if (!command.jsonEnabled()) {
		ux.stderr(
			`${isInteractive() ? colors().yellow("!") : "[WARN]"} ${message}`,
		);
	}
}

export function errorPrefix(): string {
	return isInteractive() ? colors().red("x") : "[ERROR]";
}

export function nextSteps(command: Command, steps: string[]): void {
	section(command, "Next steps");
	for (const [index, step] of steps.entries()) {
		command.log(`  ${index + 1}. ${step}`);
	}
}

export async function withSpinner<T>(
	command: Command,
	status: string,
	task: () => Promise<T>,
): Promise<T> {
	if (!isInteractive() || command.jsonEnabled()) return task();

	ux.action.start(status);
	const palette = colors();
	let completed = false;
	try {
		const result = await task();
		// Core workspace operations can report failure without rejecting.
		completed = !(
			result !== null &&
			typeof result === "object" &&
			"success" in result &&
			result.success === false
		);
		return result;
	} finally {
		ux.action.stop(completed ? palette.green("done") : palette.red("failed"));
	}
}
