import { addPlugin } from "@firewake/core";
import { Args, Command } from "@oclif/core";

import { section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginAdd extends Command {
	static override description =
		"Install an integration plugin into the current workspace";

	static override args = {
		spec: Args.string({
			description: "Plugin npm package name or version spec",
			required: true,
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %> @firewake/plugin-supabase",
		"<%= config.bin %> <%= command.id %> @firewake/plugin-supabase@1.0.0",
	];

	public async run(): Promise<void> {
		const { args } = await this.parse(PluginAdd);
		section(this, "Add plugin");

		const result = await runCommandAction(() =>
			withSpinner(this, `Installing plugin "${args.spec}"`, () =>
				addPlugin({
					rootDirectory: process.cwd(),
					spec: args.spec,
				}),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to add plugin.", result.issues);
		}

		success(
			this,
			`Added plugin "${result.plugin.packageName}@${result.plugin.version}" (${result.plugin.manifest.displayName}).`,
		);
	}
}
