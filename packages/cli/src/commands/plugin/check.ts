import { checkPlugin } from "@firewake/sdk";
import { Args, Command } from "@oclif/core";

import { info, section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginCheck extends Command {
	static override description =
		"Authoring: validate a Firewake plugin package without executing commands";

	static override args = {
		dir: Args.string({
			description: "Path to the plugin package directory",
			default: ".",
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %>",
		"<%= config.bin %> <%= command.id %> ./plugins/nextjs",
	];

	public async run(): Promise<void> {
		const { args } = await this.parse(PluginCheck);
		section(this, "Check plugin package");

		const result = await runCommandAction(() =>
			withSpinner(this, "Validating plugin package", () =>
				checkPlugin(args.dir),
			),
		);

		if (!result.success) {
			failWithIssues("Plugin check failed.", result.issues);
		}

		if (result.plugin) {
			success(
				this,
				`Plugin "${result.plugin.packageName}@${result.plugin.version}" (${result.plugin.manifest.kind}) is valid.`,
			);
		}

		if (result.checkedVariants.length > 0) {
			info(
				this,
				`Verified command variants: ${result.checkedVariants.join(", ")}.`,
			);
		}

		if (result.checkedTemplates.length > 0) {
			info(this, `Verified templates: ${result.checkedTemplates.join(", ")}.`);
		}
	}
}
