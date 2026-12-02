export interface CliIssue {
	code: string;
	message: string;
}

export function formatIssues(
	prefix: string,
	issues: readonly CliIssue[],
): string {
	if (issues.length === 0) {
		return prefix;
	}

	if (issues.length === 1) {
		return `${prefix}\n${issues[0]?.message}`;
	}

	return `${prefix}\n${issues.map((issue) => `  ${issue.message}`).join("\n")}`;
}
