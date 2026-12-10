import { run as oclifRun } from "@oclif/core";

export function run(
	...args: Parameters<typeof oclifRun>
): ReturnType<typeof oclifRun> {
	if (process.platform === "win32" && !process.env.SHELL) {
		process.env.SHELL = process.env.COMSPEC || "cmd.exe";
	}
	return oclifRun(...args);
}
