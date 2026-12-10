import { installPlugins } from "@firewake/core";
import { Command } from "@oclif/core";

import { info, section, success, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class Install extends Command {
	static override description =
		"Restore plugins declared in firewake/package.json";

	static override examples = ["<%= config.bin %> <%= command.id %>"];

	public async run(): Promise<void> {
		await this.parse(Install);
		section(this, "Install plugins");

		const result = await runCommandAction(() =>
			withSpinner(this, "Installing workspace plugins", () =>
				installPlugins({ rootDirectory: process.cwd() }),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to install plugins.", result.issues);
		}

		if (result.installedCount === 0) {
			info(this, "No plugins are declared in this workspace.");
			return;
		}

		const label = result.installedCount === 1 ? "plugin" : "plugins";
		success(this, `Installed ${result.installedCount} ${label}.`);
	}
}
