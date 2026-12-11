import { relative } from "node:path";

import { loadModels, loadWorkspace } from "@firewake/core";
import { Command, Flags } from "@oclif/core";

import { section, success, warn, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

function formatModelIssue(
	cwd: string,
	issue: { code: string; message: string; filePath?: string },
) {
	const filePrefix =
		issue.filePath !== undefined
			? `${relative(cwd, issue.filePath).replaceAll("\\", "/")}: `
			: "";
	return {
		code: issue.code,
		message: `${filePrefix}${issue.message}`,
	};
}

export default class Validate extends Command {
	static override description =
		"Validate the firewake workspace configuration and entity models";

	static override flags = {
		strict: Flags.boolean({
			description: "Treat model warnings as errors",
			default: false,
		}),
	};

	async run(): Promise<void> {
		const { flags } = await this.parse(Validate);
		const cwd = process.cwd();
		section(this, "Validate workspace");

		const result = await runCommandAction(() =>
			withSpinner(this, "Checking workspace configuration", () =>
				loadWorkspace(cwd),
			),
		);

		if (!result.success) {
			failWithIssues("Workspace validation failed.", result.issues);
		}

		const modelsResult = await runCommandAction(() =>
			withSpinner(this, "Checking entity models", () => loadModels(cwd)),
		);

		if (!modelsResult.success) {
			failWithIssues(
				"Model validation failed.",
				modelsResult.issues.map((issue) => formatModelIssue(cwd, issue)),
			);
		}

		const warnings = modelsResult.warnings.map((issue) =>
			formatModelIssue(cwd, issue),
		);

		if (warnings.length > 0) {
			if (flags.strict) {
				failWithIssues("Model validation failed (strict mode).", warnings);
			}
			for (const warning of warnings) {
				warn(this, warning.message);
			}
		}

		const typeSuffix =
			result.workspace.config.type !== undefined
				? ` (type: ${result.workspace.config.type})`
				: "";
		const modelCount = modelsResult.models.length;
		const modelSummary = `${modelCount} ${modelCount === 1 ? "model" : "models"}`;
		const warningSummary =
			warnings.length > 0
				? `, ${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}`
				: "";
		success(
			this,
			`Workspace "${result.workspace.config.name}" is valid${typeSuffix} (${modelSummary}${warningSummary}).`,
		);
	}
}
