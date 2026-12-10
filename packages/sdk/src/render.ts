import type {
	CommandRenderContext,
	PackageManager,
	PluginManifest,
} from "./contract";

export interface RenderedCommand {
	executable: string;
	args: string[];
	argv: string[];
	display: string;
}

export interface CommandRenderIssue {
	code: "TEMPLATE_RENDER_ERROR";
	message: string;
}

export type RenderPluginCommandsResult =
	| { success: true; commands: RenderedCommand[] }
	| { success: false; issues: CommandRenderIssue[] };

const PLACEHOLDER_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

export function formatCommandForDisplay(argv: readonly string[]): string {
	return argv
		.map((arg) => {
			if (arg.length === 0) return '""';
			if (/^[A-Za-z0-9_./:@=+-]+$/.test(arg)) return arg;
			return `"${arg.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
		})
		.join(" ");
}

export function resolveNewCommands(
	manifest: PluginManifest,
	packageManager?: PackageManager,
): readonly (readonly string[])[] | undefined {
	const newCommands = manifest.commands?.new;
	if (newCommands === undefined) return undefined;
	if (
		packageManager !== undefined &&
		newCommands[packageManager] !== undefined
	) {
		return newCommands[packageManager];
	}
	return newCommands.default;
}

export function renderPluginCommands(
	commandSpecs: readonly (readonly string[])[],
	context: CommandRenderContext,
): RenderPluginCommandsResult {
	const values: Record<string, string> = Object.assign(Object.create(null), {
		projectName: context.projectName,
		"project-name": context.projectName,
		projectDir: context.projectDir,
		"project-dir": context.projectDir,
		packageManager: context.packageManager,
		"package-manager": context.packageManager,
	});

	for (const [key, value] of Object.entries(values)) {
		if (value.includes("\u0000")) {
			return {
				success: false,
				issues: [
					{
						code: "TEMPLATE_RENDER_ERROR",
						message: `Context value "${key}" must not contain null bytes.`,
					},
				],
			};
		}
	}

	const issues: CommandRenderIssue[] = [];
	const commands: RenderedCommand[] = [];

	for (const rawArgv of commandSpecs) {
		const argv = rawArgv.map((token) =>
			token.replace(PLACEHOLDER_PATTERN, (match, key: string) => {
				if (!Object.hasOwn(values, key)) {
					issues.push({
						code: "TEMPLATE_RENDER_ERROR",
						message: `Unknown placeholder "${match}" in plugin command.`,
					});
					return match;
				}
				return values[key] ?? "";
			}),
		);

		const [executable, ...args] = argv;
		if (executable === undefined || executable.length === 0) {
			issues.push({
				code: "TEMPLATE_RENDER_ERROR",
				message: "Rendered command has an empty executable.",
			});
			continue;
		}

		commands.push({
			executable,
			args,
			argv,
			display: formatCommandForDisplay(argv),
		});
	}

	if (issues.length > 0) {
		return { success: false, issues };
	}

	return { success: true, commands };
}
