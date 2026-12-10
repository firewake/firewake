import { loadWorkspace } from "@firewake/core";
import { Command } from "@oclif/core";

import { section, success, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class Validate extends Command {
	static override description = "Validate the firewake workspace configuration";

	async run(): Promise<void> {
		await this.parse(Validate);
		section(this, "Validate workspace");

		const result = await runCommandAction(() =>
			withSpinner(this, "Checking workspace configuration", () =>
				loadWorkspace(process.cwd()),
			),
		);

		if (!result.success) {
			failWithIssues("Workspace validation failed.", result.issues);
		}

		const typeSuffix =
			result.workspace.config.type !== undefined
				? ` (type: ${result.workspace.config.type})`
				: "";
		success(
			this,
			`Workspace "${result.workspace.config.name}" is valid${typeSuffix}.`,
		);
	}
}
