export interface CliIssue {
	code: string;
	message: string;
}

export function formatIssues(
	header: string,
	issues: readonly CliIssue[],
	suggestions: readonly string[] = [],
): string {
	const lines = [header, ...issues.map(({ message }) => bullet(message))];

	if (suggestions.length > 0) {
		lines.push("Suggestions:", ...suggestions.map(bullet));
	}

	return lines.join("\n");
}

function bullet(message: string): string {
	return `  - ${message.replace(/\r?\n/g, "\n    ")}`;
}
