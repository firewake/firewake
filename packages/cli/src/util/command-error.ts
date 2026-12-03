import type { Command } from "@oclif/core";

import { type CliIssue, formatIssues } from "./format-issues.js";

const unexpectedErrorMessage =
	"Unexpected error; rerun with debug output or report this issue.";

export async function runCommandAction<T>(
	command: Command,
	action: () => Promise<T>,
): Promise<T> {
	try {
		return await action();
	} catch (error) {
		command.error(unexpectedErrorMessage, {
			code: "UNEXPECTED_ERROR",
			...(error instanceof Error ? { cause: error } : {}),
		});
		return undefined as never;
	}
}

export function failWithIssues(
	command: Command,
	prefix: string,
	issues: readonly CliIssue[],
	options: {
		suggestions?: string[];
	} = {},
): never {
	const primary = issues[0];

	command.error(formatIssues(prefix, issues), {
		...(primary?.code === undefined ? {} : { code: primary.code }),
		...(options.suggestions === undefined
			? {}
			: { suggestions: options.suggestions }),
	});
	return undefined as never;
}
