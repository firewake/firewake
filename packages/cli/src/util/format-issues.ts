import { relative } from "node:path";

export interface CliIssue {
	code: string;
	message: string;
}

export function formatFileIssue(
	cwd: string,
	issue: { code: string; message: string; filePath?: string },
): CliIssue {
	const filePrefix =
		issue.filePath !== undefined
			? `${relative(cwd, issue.filePath).replaceAll("\\", "/")}: `
			: "";
	return {
		code: issue.code,
		message: `${filePrefix}${issue.message}`,
	};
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

export function suggestionsForIssue(
	code: string | undefined,
): string[] | undefined {
	switch (code) {
		case "DIRECTORY_EXISTS":
			return [
				"Choose a different name or target directory.",
				"Remove or rename the existing directory, then try again.",
			];
		case "INVALID_NAME":
			return [
				'Use a simple folder name such as "my-app".',
				'Do not include path separators or use "." / "..".',
			];
		case "WRITE_FAILED":
			return [
				"Check that you have write permission in the target directory.",
				"Retry the command after resolving any filesystem issues.",
			];
		case "FILE_NOT_FOUND":
			return [
				"Run this command inside a workspace, or create one with `firewake new <name>`.",
			];
		case "PLUGIN_NOT_FOUND":
			return [
				"Check that the plugin name or version is spelled correctly.",
				"Verify your npm registry configuration and network access.",
			];
		case "PLUGIN_INSTALL_FAILED":
			return [
				"Check your network connection and npm registry settings.",
				"Verify that the package spec is valid and accessible to npm.",
			];
		case "PLUGIN_INVALID":
			return [
				"Verify that the package is a Firewake plugin with a valid `firewake` block in package.json.",
				"Plugin authors can validate a package with `firewake plugin check`.",
			];
		case "PLUGIN_INCOMPATIBLE":
			return ["Update Firewake to a newer version that supports this plugin."];
		case "PLUGIN_UNTRUSTED":
			return [
				"Review the plugin commands and run interactively to confirm, or pass `--yes`.",
			];
		case "PLUGIN_NOT_DECLARED":
			return [
				"Ensure the project-type plugin in `firewake/firewake.yaml` is declared in `firewake/package.json`.",
			];
		case "PLUGIN_NOT_INSTALLED":
			return [
				"Run `firewake install` to restore the plugins declared in `firewake/package.json`.",
			];
		case "PROJECT_TYPE_IMMUTABLE":
			return [
				"The project type is fixed when creating a workspace with `firewake new <name> <type>`.",
				"Use `firewake plugin update` to update the active project-type plugin to a new version.",
			];
		case "TOOLING_BUSY":
			return [
				"Wait for the other Firewake CLI or Studio plugin operation to finish, then try again.",
			];
		case "NPM_NOT_AVAILABLE":
			return [
				"Install Node.js with npm and ensure `npm` is available on your PATH.",
			];
		case "SCAFFOLD_FAILED":
			return [
				"Inspect the output of the scaffold command above.",
				"You can retry with `--no-scaffold` to create the Firewake configuration without running the plugin scaffold command.",
			];
		case "SCAFFOLD_DID_NOT_CREATE_DIRECTORY":
			return [
				"Verify the plugin's `firewake.commands.new` creates `./{{projectName}}`.",
				"You can run `firewake new` with `--no-scaffold` to skip the scaffold command.",
			];
		case "MODEL_EXISTS":
			return [
				"Choose a different entity name, or edit the existing YAML file under `firewake/models/`.",
			];
		case "NAME_MISMATCH":
			return [
				"Rename the file or update `name` in the model YAML so both match.",
			];
		case "UNKNOWN_RELATION_TARGET":
			return [
				"Create the missing entity model with `firewake model create <name>`.",
				"Or update the relation's `target` to an existing entity name.",
			];
		case "UNKNOWN_RELATION_INVERSE":
			return [
				"Add the matching relation field on the target entity model.",
				"Or remove `inverse` if the relation is intended to be one-sided.",
			];
		case "INVALID_RELATION_INVERSE":
			return [
				"Ensure the inverse relation targets this entity with a compatible cardinality (`one-to-many` <-> `many-to-one`, `one-to-one` <-> `one-to-one`, `many-to-many` <-> `many-to-many`).",
			];
		case "TEMPLATE_NOT_FOUND":
			return [
				"Verify that every template `source` in `package.json#firewake.templates` exists and is included in `package.json#files`.",
			];
		case "TEMPLATE_SYNTAX_ERROR":
			return [
				"Fix the Handlebars syntax error in the template file or output path and validate with `firewake plugin check`.",
			];
		case "TEMPLATE_RENDER_ERROR":
			return [
				"Check that all template placeholders match the Firewake template context contract and helper names.",
			];
		case "INVALID_TEMPLATE_SOURCE":
			return [
				"Template `source` paths must resolve to a file inside the plugin package directory.",
			];
		case "INVALID_OUTPUT_PATH":
			return [
				"Template `output` paths must resolve inside the workspace root and outside the reserved `firewake/` directory.",
			];
		case "GENERATION_PATH_CONFLICT":
			return [
				"Ensure no two plugin templates produce the same target file path.",
			];
		default:
			return undefined;
	}
}

function bullet(message: string): string {
	return `  - ${message.replace(/\r?\n/g, "\n    ")}`;
}
