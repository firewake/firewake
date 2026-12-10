import { updatePlugin } from "@firewake/core";
import { Args, Command, Flags } from "@oclif/core";

import { info, section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginUpdate extends Command {
	static override description =
		"Update one or all plugins in the current workspace";

	static override args = {
		plugin: Args.string({
			description:
				"Plugin package name or plugin id (omit to update all configured plugins)",
			required: false,
		}),
	};

	static override flags = {
		to: Flags.string({
			description:
				"Explicit npm version spec for the updated plugin (requires plugin argument)",
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %>",
		"<%= config.bin %> <%= command.id %> @firewake/plugin-nextjs",
		"<%= config.bin %> <%= command.id %> nextjs --to @firewake/plugin-nextjs@1.1.0",
	];

	public async run(): Promise<void> {
		const { args, flags } = await this.parse(PluginUpdate);
		section(this, "Update plugins");

		const status = args.plugin
			? `Updating plugin "${args.plugin}"`
			: "Updating workspace plugins";

		const result = await runCommandAction(() =>
			withSpinner(this, status, () =>
				updatePlugin({
					rootDirectory: process.cwd(),
					...(args.plugin !== undefined ? { plugin: args.plugin } : {}),
					...(flags.to !== undefined ? { to: flags.to } : {}),
				}),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to update plugins.", result.issues);
		}

		if (result.updated.length === 0) {
			info(this, "No plugins are configured in this workspace.");
			return;
		}

		for (const item of result.updated) {
			success(
				this,
				`Updated "${item.packageName}" (${item.previousVersion} -> ${item.installedVersion}).`,
			);
		}
	}
}
