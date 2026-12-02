import { loadWorkspace } from "@firewake/core";
import { Command } from "@oclif/core";

import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class Validate extends Command {
	static override description = "Validate the firewake workspace configuration";

	async run(): Promise<void> {
		await this.parse(Validate);

		const result = await runCommandAction(this, () =>
			loadWorkspace(process.cwd()),
		);

		if (!result.success) {
			failWithIssues(
				this,
				"Workspace validation failed.",
				result.issues,
				result.issues[0]?.code === "FILE_NOT_FOUND"
					? {
							suggestions: [
								"Run this command inside a workspace, or create one with `firewake new <name>`.",
							],
						}
					: {},
			);
		}

		this.log(`Workspace "${result.workspace.config.name}" is valid.`);
	}
}
