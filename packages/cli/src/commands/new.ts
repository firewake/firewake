import { relative } from "node:path";

import { createWorkspace, type TrustPromptRequest } from "@firewake/core";
import { type PackageManager, SUPPORTED_PACKAGE_MANAGERS } from "@firewake/sdk";
import { confirm } from "@inquirer/prompts";
import { Args, Command, Flags } from "@oclif/core";

import {
	canPrompt,
	info,
	nextSteps,
	section,
	success,
	withSpinner,
} from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class New extends Command {
	static override args = {
		name: Args.string({
			description: "Name of the new workspace directory",
			required: true,
		}),
		type: Args.string({
			description:
				"Optional project-type plugin (shorthand like nextjs or npm package name)",
			required: false,
		}),
	};

	static override flags = {
		type: Flags.string({
			char: "t",
			description:
				"Project-type plugin (shorthand like nextjs or npm package name)",
		}),
		"package-manager": Flags.string({
			description: "Package manager for selecting the plugin new command",
			options: [...SUPPORTED_PACKAGE_MANAGERS],
		}),
		yes: Flags.boolean({
			char: "y",
			default: false,
			description:
				"Automatically trust third-party plugins to execute scaffold commands",
		}),
		"no-scaffold": Flags.boolean({
			default: false,
			description:
				"Install the plugin and configure type without running its scaffold command",
		}),
	};

	static override description =
		"Create a new project directory with a firewake workspace configuration";

	static override examples = [
		"<%= config.bin %> <%= command.id %> my-app",
		"<%= config.bin %> <%= command.id %> my-app nextjs",
		"<%= config.bin %> <%= command.id %> my-app --type @firewake/plugin-nextjs --package-manager pnpm",
		"<%= config.bin %> <%= command.id %> my-app --type nextjs --no-scaffold",
	];

	public async run(): Promise<void> {
		const { args, flags } = await this.parse(New);

		if (args.type !== undefined && flags.type !== undefined) {
			failWithIssues(
				"Failed to create workspace.",
				[
					{
						code: "PLUGIN_INVALID",
						message:
							"Specify the project type either as a positional argument or with --type, not both.",
					},
				],
				{
					suggestions: [
						"Use `firewake new <name> <type>` or `firewake new <name> --type <type>`.",
					],
				},
			);
		}

		const typeSpec = args.type ?? flags.type;
		const packageManager = flags["package-manager"] as
			| PackageManager
			| undefined;

		section(this, "Create workspace");

		const confirmTrust = canPrompt()
			? async (request: TrustPromptRequest): Promise<boolean> => {
					info(
						this,
						`Plugin "${request.packageName}@${request.version}" (${request.displayName}) wants to run:`,
					);
					for (const command of request.commands) {
						this.log(`  $ ${command.display}`);
					}
					try {
						return await confirm({
							message: "Run these scaffold commands?",
							default: false,
						});
					} catch (error) {
						if (error instanceof Error && error.name === "ExitPromptError") {
							return false;
						}
						throw error;
					}
				}
			: undefined;

		const runCreate = () =>
			createWorkspace({
				name: args.name,
				parentDirectory: process.cwd(),
				...(typeSpec !== undefined ? { type: typeSpec } : {}),
				...(packageManager !== undefined ? { packageManager } : {}),
				noScaffold: flags["no-scaffold"],
				trustAll: flags.yes,
				...(confirmTrust !== undefined ? { confirmTrust } : {}),
				onStage: (stage) => {
					if (stage === "installing-plugin") {
						info(this, `Installing project-type plugin "${typeSpec}"...`);
					} else if (stage === "scaffolding") {
						info(this, "Running plugin scaffold command...");
					} else if (stage === "finalizing") {
						info(this, "Finalizing Firewake workspace...");
					}
				},
				onCommandStart: (command) => {
					info(this, `Executing: ${command.display}`);
				},
			});

		const result = await runCommandAction(() =>
			typeSpec === undefined
				? withSpinner(this, "Creating workspace", runCreate)
				: runCreate(),
		);

		if (!result.success) {
			failWithIssues("Failed to create workspace.", result.issues);
		}

		const { workspace, plugin } = result;
		const root = displayPath(workspace.rootDirectory);

		if (plugin !== undefined) {
			success(
				this,
				`Created workspace "${workspace.config.name}" with type "${plugin.packageName}" (${plugin.manifest.displayName} v${plugin.version}).`,
			);
		} else {
			success(this, `Created workspace "${workspace.config.name}".`);
		}
		nextSteps(this, [`cd ${root}`, `${this.config.bin} validate`]);
	}
}

function displayPath(absolutePath: string): string {
	const relativePath = relative(process.cwd(), absolutePath).replaceAll(
		"\\",
		"/",
	);

	if (relativePath.length === 0) {
		return ".";
	}

	if (relativePath.startsWith("..")) {
		return absolutePath;
	}

	return relativePath;
}
