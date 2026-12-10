import { removePlugin } from "@firewake/core";
import { Args, Command } from "@oclif/core";

import { section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginRemove extends Command {
	static override description =
		"Remove an integration plugin from the current workspace";

	static override args = {
		plugin: Args.string({
			description: "Plugin package name or plugin id",
			required: true,
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %> @firewake/plugin-supabase",
		"<%= config.bin %> <%= command.id %> supabase",
	];

	public async run(): Promise<void> {
		const { args } = await this.parse(PluginRemove);
		section(this, "Remove plugin");

		const result = await runCommandAction(() =>
			withSpinner(this, `Removing plugin "${args.plugin}"`, () =>
				removePlugin({
					rootDirectory: process.cwd(),
					plugin: args.plugin,
				}),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to remove plugin.", result.issues);
		}

		success(this, `Removed plugin "${result.packageName}".`);
	}
}
