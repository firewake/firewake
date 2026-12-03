import { type ExecFileException, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const binPath = fileURLToPath(new URL("../../bin/run.js", import.meta.url));

export interface BinResult {
	exitCode: number;
	stderr: string;
	stdout: string;
}

type ExecFileFailure = ExecFileException & { stderr?: string; stdout?: string };

/**
 * Runs the real `bin/run.js` entrypoint in a child process, the way an
 * installed CLI is started. Use sparingly: most behavior is covered
 * in-process through `runFirewake`.
 */
export async function runBin(args: string[], cwd: string): Promise<BinResult> {
	const pending = execFileAsync(process.execPath, [binPath, ...args], {
		cwd,
		env: {
			...process.env,
			FORCE_COLOR: "0",
			// Vitest sets NODE_ENV=test, which changes oclif's startup behavior.
			// An installed CLI never runs that way.
			NODE_ENV: "production",
		},
		timeout: 30_000,
		windowsHide: true,
	});

	// The CLI never reads stdin; make sure it can never wait for it.
	pending.child.stdin?.end();

	try {
		const { stderr, stdout } = await pending;
		return { exitCode: 0, stderr, stdout };
	} catch (error) {
		const failure = error as ExecFileFailure;

		if (typeof failure.code === "number") {
			return {
				exitCode: failure.code,
				stderr: failure.stderr ?? "",
				stdout: failure.stdout ?? "",
			};
		}

		// Timeout or spawn failure: surface everything we captured so a CI
		// failure is diagnosable instead of a bare test timeout.
		throw new Error(
			[
				`firewake ${args.join(" ")} did not complete (${failure.killed ? "timed out" : failure.message})`,
				`--- stdout ---\n${failure.stdout ?? ""}`,
				`--- stderr ---\n${failure.stderr ?? ""}`,
			].join("\n"),
			{ cause: error },
		);
	}
}
