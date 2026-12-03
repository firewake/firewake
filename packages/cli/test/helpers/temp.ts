import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach } from "vitest";

const directories: string[] = [];

afterEach(async () => {
	await Promise.all(
		directories.splice(0).map((directory) =>
			rm(directory, {
				force: true,
				maxRetries: 10,
				recursive: true,
				retryDelay: 100,
			}),
		),
	);
});

export async function makeTempDirectory(): Promise<string> {
	const directory = await mkdtemp(join(tmpdir(), "firewake-cli-"));
	directories.push(directory);
	return directory;
}
