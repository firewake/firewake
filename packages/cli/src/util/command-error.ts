import { Errors, getLogger, settings, ux } from "@oclif/core";

import { errorPrefix } from "./cli-ux.js";
import {
	type CliIssue,
	formatIssues,
	suggestionsForIssue,
} from "./format-issues.js";

const unexpectedErrorMessage =
	"Unexpected error. Rerun with DEBUG=* for details.";

class FirewakeCommandError extends Errors.CLIError {}

export async function runCommandAction<T>(
	action: () => Promise<T>,
): Promise<T> {
	try {
		return await action();
	} catch (error) {
		return fail(unexpectedErrorMessage, {
			code: "UNEXPECTED_ERROR",
			...(error instanceof Error ? { cause: error } : {}),
		});
	}
}

export function failWithIssues(
	prefix: string,
	issues: readonly CliIssue[],
	options: {
		cause?: Error;
		exit?: number;
		suggestions?: string[];
	} = {},
): never {
	const primary = issues[0];
	const suggestions = options.suggestions ?? suggestionsForIssue(primary?.code);

	return fail(formatIssues(prefix, issues, suggestions), {
		...options,
		...(suggestions === undefined ? {} : { suggestions }),
		...(primary?.code === undefined ? {} : { code: primary.code }),
	});
}

function fail(
	message: string,
	options: {
		code?: string;
		suggestions?: string[];
		cause?: Error;
		exit?: number;
	},
): never {
	throw Object.assign(new FirewakeCommandError(message, options), {
		cause: options.cause,
	});
}

export function renderCommandError(error: unknown): number | undefined {
	if (!(error instanceof FirewakeCommandError) || settings.debug) return;

	const codeLine = error.code ? `\nCode: ${error.code}` : "";
	ux.stderr(`${errorPrefix()} ${error.message}${codeLine}`);
	getLogger().error("%O", error);

	return typeof error.oclif.exit === "number" ? error.oclif.exit : 1;
}
