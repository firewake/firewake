import { relative } from "node:path";

import { loadModels, loadWorkspace } from "@firewake/core";
import { Command } from "@oclif/core";

import { section, success, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class Validate extends Command {
	static override description =
		"Validate the firewake workspace configuration and entity models";

	async run(): Promise<void> {
		await this.parse(Validate);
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
				modelsResult.issues.map((issue) => {
					const filePrefix =
						issue.filePath !== undefined
							? `${relative(cwd, issue.filePath).replaceAll("\\", "/")}: `
							: "";
					return {
						code: issue.code,
						message: `${filePrefix}${issue.message}`,
					};
				}),
			);
		}

		const typeSuffix =
			result.workspace.config.type !== undefined
				? ` (type: ${result.workspace.config.type})`
				: "";
		const modelCount = modelsResult.models.length;
		const modelSummary = `${modelCount} ${modelCount === 1 ? "model" : "models"}`;
		success(
			this,
			`Workspace "${result.workspace.config.name}" is valid${typeSuffix} (${modelSummary}).`,
		);
	}
}
