import { relative } from "node:path";
import { generateWorkspace } from "@firewake/core";
import { Command } from "@oclif/core";

import { info, section, success, warn, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";
import { formatFileIssue } from "../util/format-issues.js";

export default class Generate extends Command {
	static override description =
		"Generate project files from installed Firewake plugin templates and entity models";

	static override examples = ["<%= config.bin %> <%= command.id %>"];

	async run(): Promise<void> {
		const cwd = process.cwd();
		section(this, "Generate files");

		const result = await runCommandAction(() =>
			withSpinner(this, "Generating files from plugin templates", () =>
				generateWorkspace({ rootDirectory: cwd }),
			),
		);

		if (!result.success) {
			failWithIssues(
				"Code generation failed.",
				result.issues.map((issue) => formatFileIssue(cwd, issue)),
			);
		}

		for (const warning of result.warnings) {
			warn(this, formatFileIssue(cwd, warning).message);
		}

		if (result.templateCount === 0) {
			info(this, "No templates are declared by the installed plugins.");
			return;
		}

		if (result.files.length === 0) {
			info(
				this,
				"No files were generated (entity-scoped templates require at least one model under firewake/models/).",
			);
			return;
		}

		for (const file of result.files) {
			const status = file.existedBefore ? "updated" : "created";
			this.log(`  ${status.padEnd(7)} ${file.relativePath}`);
			for (const stalePath of file.cleanupPaths ?? []) {
				this.log(
					`  removed ${relative(cwd, stalePath).replaceAll("\\", "/")}`,
				);
			}
		}

		const fileSummary = `${result.files.length} ${result.files.length === 1 ? "file" : "files"}`;
		const pluginSummary = `${result.pluginCount} ${result.pluginCount === 1 ? "plugin" : "plugins"}`;
		success(this, `Generated ${fileSummary} from ${pluginSummary}.`);
	}
}
