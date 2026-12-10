import { listPlugins } from "@firewake/core";
import { Command } from "@oclif/core";

import { info, section, warn, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginList extends Command {
	static override description =
		"List plugins configured in the current workspace";

	static override examples = ["<%= config.bin %> <%= command.id %>"];

	public async run(): Promise<void> {
		await this.parse(PluginList);
		section(this, "Workspace plugins");

		const result = await runCommandAction(() =>
			withSpinner(this, "Reading workspace plugins", () =>
				listPlugins(process.cwd()),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to list plugins.", result.issues);
		}

		if (result.plugins.length === 0) {
			info(this, "No plugins are configured in this workspace.");
			return;
		}

		for (const plugin of result.plugins) {
			const role = plugin.isActiveType
				? "project-type (active)"
				: (plugin.kind ?? "unknown");
			const version = plugin.installedVersion ?? plugin.declaredVersion;
			const status = plugin.installed
				? plugin.invalidMessage
					? `invalid (${plugin.invalidMessage})`
					: "installed"
				: "not installed";
			const idLabel = plugin.id ? ` [${plugin.id}]` : "";
			this.log(
				`  - ${plugin.packageName}@${version}${idLabel} · ${role} · ${status}`,
			);
		}

		if (result.needsInstall) {
			warn(
				this,
				"Some plugins are not installed locally. Run `firewake install` to restore them.",
			);
		}
	}
}
