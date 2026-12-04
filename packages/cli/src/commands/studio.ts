import { loadWorkspace } from "@firewake/core";
import { Command, Flags } from "@oclif/core";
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
		const projectRoot = process.cwd();
		const workspace = await runCommandAction(this, () =>
			loadWorkspace(projectRoot),
		);
		if (!workspace.success) {
			const missing = workspace.issues.some(
				(issue) => issue.code === "FILE_NOT_FOUND",
			);
			if (
				missing ||
				workspace.issues.some((issue) => issue.code === "FILE_READ_FAILED")
			) {
				failWithIssues(this, "Cannot open Firewake Studio.", workspace.issues, {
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
			studio.close();
		};
		// Keep both handlers installed until the HTTP server has drained.
		process.on("SIGINT", stop);
		process.on("SIGTERM", stop);
		try {
			this.log(`Firewake Studio: ${studio.url}`);
			if (!flags["no-open"]) {
				void this.openBrowser(studio.url);
			}
			await studio.closed;
		} finally {
			process.removeListener("SIGINT", stop);
			process.removeListener("SIGTERM", stop);
		}
	}

	private async start(projectRoot: string, port: number) {
		try {
			const { startStudio } = await import("@firewake/studio");
			return await startStudio({ projectRoot, port });
		} catch (error) {
			if (
				error &&
				typeof error === "object" &&
				"code" in error &&
				error.code === "EADDRINUSE"
			) {
				this.error(
					`Studio port ${port} is already in use. Choose another port with --port.`,
					{
						code: "EADDRINUSE",
					},
				);
			}
			throw error;
		}
	}

	private async openBrowser(url: string) {
		const warn = () =>
			this.warn(`Could not open a browser. Open ${url} manually.`);
		try {
			const { default: open } = await import("open");
			const child = await open(url);
			child.once("error", warn);
		} catch {
			warn();
		}
	}
}
