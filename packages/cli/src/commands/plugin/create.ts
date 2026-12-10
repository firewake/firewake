import { relative } from "node:path";

import {
	createPluginScaffold,
	PLUGIN_KINDS,
	type PluginKind,
} from "@firewake/sdk";
import { Args, Command, Flags } from "@oclif/core";

import { nextSteps, section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class PluginCreate extends Command {
	static override description =
		"Authoring: scaffold a new Firewake plugin package (runs outside a workspace)";

	static override args = {
		dir: Args.string({
			description: "Target directory for the new plugin package",
			required: true,
		}),
	};

	static override flags = {
		name: Flags.string({
			description: "npm package name (defaults to directory name)",
		}),
		id: Flags.string({
			description:
				"Plugin id in kebab-case (derived from package name by default)",
		}),
		kind: Flags.string({
			description: "Plugin kind",
			options: [...PLUGIN_KINDS],
			default: "project-type",
		}),
		"display-name": Flags.string({
			description: "Human-readable plugin display name",
		}),
		description: Flags.string({
			description: "Short plugin description",
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %> ./my-plugin --name firewake-plugin-astro --id astro",
		"<%= config.bin %> <%= command.id %> ./my-integration --kind integration",
	];

	public async run(): Promise<void> {
		const { args, flags } = await this.parse(PluginCreate);
		section(this, "Create plugin package");

		const result = await runCommandAction(() =>
			withSpinner(this, "Creating plugin scaffold", () =>
				createPluginScaffold(args.dir, {
					...(flags.name !== undefined ? { name: flags.name } : {}),
					...(flags.id !== undefined ? { id: flags.id } : {}),
					kind: flags.kind as PluginKind,
					...(flags["display-name"] !== undefined
						? { displayName: flags["display-name"] }
						: {}),
					...(flags.description !== undefined
						? { description: flags.description }
						: {}),
				}),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to create plugin package.", result.issues);
		}

		const rel = relative(process.cwd(), result.directory).replaceAll("\\", "/");
		const displayDir =
			rel.length === 0 ? "." : rel.startsWith("..") ? result.directory : rel;

		success(
			this,
			`Created plugin "${result.plugin.packageName}" (${result.plugin.manifest.kind}) in ${displayDir}.`,
		);
		nextSteps(this, [`cd ${displayDir}`, `${this.config.bin} plugin check`]);
	}
}
