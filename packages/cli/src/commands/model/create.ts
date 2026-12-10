import { relative } from "node:path";

import { createModel, loadWorkspace } from "@firewake/core";
import { Args, Command, Flags } from "@oclif/core";

import { nextSteps, section, success, withSpinner } from "../../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../../util/command-error.js";

export default class ModelCreate extends Command {
	static override description =
		"Create a new entity model YAML file under firewake/models/";

	static override args = {
		name: Args.string({
			description:
				'Entity name in lowercase kebab-case (for example "product")',
			required: true,
		}),
	};

	static override flags = {
		description: Flags.string({
			description: "Optional short description for the entity",
		}),
	};

	static override examples = [
		"<%= config.bin %> <%= command.id %> product",
		'<%= config.bin %> <%= command.id %> blog-post --description "Published article"',
	];

	public async run(): Promise<void> {
		const { args, flags } = await this.parse(ModelCreate);
		const cwd = process.cwd();
		section(this, "Create model");

		const workspace = await runCommandAction(() =>
			withSpinner(this, "Checking workspace configuration", () =>
				loadWorkspace(cwd),
			),
		);
		if (!workspace.success) {
			failWithIssues("Workspace validation failed.", workspace.issues);
		}

		const result = await runCommandAction(() =>
			withSpinner(this, `Creating model "${args.name}"`, () =>
				createModel({
					rootDirectory: cwd,
					name: args.name,
					...(flags.description !== undefined
						? { description: flags.description }
						: {}),
				}),
			),
		);

		if (!result.success) {
			failWithIssues("Failed to create model.", result.issues);
		}

		const rel = relative(cwd, result.model.filePath).replaceAll("\\", "/");
		success(this, `Created model "${result.model.name}" at ${rel}.`);
		nextSteps(this, [
			`Edit ${rel} or run \`${this.config.bin} studio\``,
			`${this.config.bin} validate`,
		]);
	}
}
