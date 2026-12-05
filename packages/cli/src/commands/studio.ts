import { loadWorkspace } from "@firewake/core";
import { Command, Flags } from "@oclif/core";

import { info, section, success, warn, withSpinner } from "../util/cli-ux.js";
import { failWithIssues, runCommandAction } from "../util/command-error.js";

export default class Studio extends Command {
	static override aliases = ["ui"];
	static override description =
		"Open Firewake Studio for the current workspace";
	static override examples = [
		"<%= config.bin %> studio",
		"<%= config.bin %> studio --port 54322 --no-open",
	];
	static override flags = {
		port: Flags.integer({
			description: "Local Studio port",
			default: 54321,
			min: 1,
			max: 65535,
		}),
		"no-open": Flags.boolean({ description: "Do not open the browser" }),
	};

	public async run(): Promise<void> {
		const { flags } = await this.parse(Studio);
		section(this, "Firewake Studio");

		const projectRoot = process.cwd();
		const workspace = await runCommandAction(() => loadWorkspace(projectRoot));
		if (!workspace.success) {
			const missing = workspace.issues.some(
				(issue) => issue.code === "FILE_NOT_FOUND",
			);
			if (
				missing ||
				workspace.issues.some((issue) => issue.code === "FILE_READ_FAILED")
			) {
				failWithIssues("Cannot open Firewake Studio.", workspace.issues, {
					suggestions: missing
						? [
								"Run this command inside a workspace, or create one with `firewake new <name>`.",
							]
						: [],
				});
			}
		}

		const studio = await this.start(projectRoot, flags.port);
		let stopping = false;
		const stop = () => {
			if (stopping) return;
			stopping = true;
			info(this, "Shutting down Studio...");
			studio.close();
		};
		// Keep both handlers installed until the HTTP server has drained.
		process.on("SIGINT", stop);
		process.on("SIGTERM", stop);
		try {
			success(this, `Studio running at ${studio.url}`);
			if (!flags["no-open"]) {
				info(this, "Opening browser...");
				void this.openBrowser(studio.url);
			}
			info(this, "Press Ctrl+C to stop Studio.");
			await studio.closed;
		} finally {
			process.removeListener("SIGINT", stop);
			process.removeListener("SIGTERM", stop);
		}
	}

	private async start(projectRoot: string, port: number) {
		try {
			return await withSpinner(
				this,
				`Starting Studio on port ${port}`,
				async () => {
					const { startStudio } = await import("@firewake/studio");
					return startStudio({ projectRoot, port });
				},
			);
		} catch (error) {
			if (
				error &&
				typeof error === "object" &&
				"code" in error &&
				error.code === "EADDRINUSE"
			) {
				return failWithIssues(
					"Cannot start Firewake Studio.",
					[
						{
							code: "EADDRINUSE",
							message: `Studio port ${port} is already in use.`,
						},
					],
					{
						suggestions: ["Choose another port with --port."],
					},
				);
			}

			return failWithIssues(
				"Cannot start Firewake Studio.",
				[
					{
						code: "STUDIO_START_FAILED",
						message:
							error instanceof Error ? error.message : "Unexpected error.",
					},
				],
				{
					exit: 1,
					...(error instanceof Error ? { cause: error } : {}),
				},
			);
		}
	}

	private async openBrowser(url: string) {
		let warned = false;
		const warnBrowser = () => {
			if (warned) return;
			warned = true;
			warn(this, `Could not open a browser. Open ${url} manually.`);
		};
		const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
			if (signal !== null || (code !== null && code !== 0)) warnBrowser();
		};
		try {
			const { default: open } = await import("open");
			const child = await open(url);
			// On Windows and WSL, open() may resolve after the launcher exits.
			if (child.exitCode !== null || child.signalCode !== null) {
				onExit(child.exitCode, child.signalCode);
				return;
			}
			child.once("error", warnBrowser);
			child.once("exit", onExit);
		} catch {
			warnBrowser();
		}
	}
}
