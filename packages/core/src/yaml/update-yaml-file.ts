import { createHash, randomUUID } from "node:crypto";
import {
	lstat,
	readFile,
	rename,
	rm,
	unlink,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { lock } from "proper-lockfile";
import { isScalar, parseDocument, stringify } from "yaml";
import type { z } from "zod";
import { parseYaml, type YamlIssue } from "./parse-yaml";

export type YamlPatchOperation =
	| { path: readonly [string, ...string[]]; value: unknown }
	| { path: readonly [string, ...string[]]; delete: true };

export type UpdateYamlFileIssue =
	| YamlIssue
	| { code: "FILE_BUSY"; message: string }
	| { code: "FILE_CHANGED"; message: string }
	| { code: "WRITE_FAILED"; message: string };

export type UpdateYamlFileResult<T> =
	| { success: true; data: T; revision: string }
	| { success: false; issues: UpdateYamlFileIssue[] };

export interface UpdateYamlFileOptions<T extends z.ZodType> {
	filePath: string;
	schema: T;
	patch: readonly YamlPatchOperation[];
	revision: string;
	changedMessage?: string;
	busyMessage?: string;
}

export type DeleteYamlFileResult =
	| { success: true }
	| {
			success: false;
			issues: {
				code: "FILE_BUSY" | "FILE_CHANGED" | "WRITE_FAILED";
				message: string;
			}[];
	  };

export interface DeleteYamlFileOptions {
	filePath: string;
	revision: string;
	changedMessage?: string;
	busyMessage?: string;
}

export function yamlRevision(source: string): string {
	return createHash("sha256").update(source).digest("hex");
}

function fileChanged(message: string): {
	success: false;
	issues: { code: "FILE_CHANGED"; message: string }[];
} {
	return {
		success: false,
		issues: [{ code: "FILE_CHANGED", message }],
	};
}

function fileBusy(message: string): {
	success: false;
	issues: { code: "FILE_BUSY"; message: string }[];
} {
	return {
		success: false,
		issues: [{ code: "FILE_BUSY", message }],
	};
}

async function checkRegularFile(filePath: string) {
	const directory = dirname(filePath);
	const parentStats = await lstat(directory);
	const fileStats = await lstat(filePath);
	if (!parentStats.isDirectory() || !fileStats.isFile()) {
		throw new Error(`Cannot edit a linked or non-regular file: ${filePath}`);
	}
	return fileStats;
}

export async function updateYamlFile<T extends z.ZodType>({
	filePath,
	schema,
	patch,
	revision,
	changedMessage = "The file changed. Reload it before saving.",
	busyMessage = "Another Firewake process is saving. Try again.",
}: UpdateYamlFileOptions<T>): Promise<UpdateYamlFileResult<z.output<T>>> {
	try {
		await checkRegularFile(filePath);
		let compromised: Error | undefined;
		const release = await lock(filePath, {
			realpath: false,
			retries: { retries: 3, minTimeout: 50 },
			onCompromised: (error) => {
				compromised = error;
			},
		});

		try {
			const file = await checkRegularFile(filePath);
			const source = await readFile(filePath, "utf8");
			if (yamlRevision(source) !== revision) {
				return fileChanged(changedMessage);
			}

			const current = parseYaml(source, schema);
			if (!current.success) return current;
			if (patch.length === 0) {
				return { success: true, data: current.data, revision };
			}

			const updated = applyYamlPatch(source, patch);
			if (updated === source) {
				return { success: true, data: current.data, revision };
			}

			const validated = parseYaml(updated, schema);
			if (!validated.success) return validated;

			const temporary = join(
				dirname(filePath),
				`.firewake-${randomUUID()}.tmp`,
			);
			try {
				await writeFile(temporary, updated, { flag: "wx", mode: file.mode });
				await checkRegularFile(filePath);
				// Other Firewake writers take the lock; external editors may not.
				if ((await readFile(filePath, "utf8")) !== source) {
					return fileChanged(changedMessage);
				}
				if (compromised) throw compromised;
				await rename(temporary, filePath);
				return {
					success: true,
					data: validated.data,
					revision: yamlRevision(updated),
				};
			} finally {
				await rm(temporary, { force: true }).catch(() => undefined);
			}
		} finally {
			// If cleanup fails, the lock expires. A committed save is still successful.
			await release().catch(() => undefined);
		}
	} catch (error) {
		if (error instanceof Error && "code" in error) {
			if (error.code === "ENOENT") return fileChanged(changedMessage);
			if (error.code === "ELOCKED") return fileBusy(busyMessage);
		}
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error ? error.message : "Could not save file.",
				},
			],
		};
	}
}

export async function deleteYamlFile({
	filePath,
	revision,
	changedMessage = "The file changed. Reload it before deleting.",
	busyMessage = "Another Firewake process is saving. Try again.",
}: DeleteYamlFileOptions): Promise<DeleteYamlFileResult> {
	try {
		await checkRegularFile(filePath);
		let compromised: Error | undefined;
		const release = await lock(filePath, {
			realpath: false,
			retries: { retries: 3, minTimeout: 50 },
			onCompromised: (error) => {
				compromised = error;
			},
		});

		try {
			await checkRegularFile(filePath);
			const source = await readFile(filePath, "utf8");
			if (yamlRevision(source) !== revision) {
				return fileChanged(changedMessage);
			}
			if (compromised) throw compromised;
			await unlink(filePath);
			return { success: true };
		} finally {
			await release().catch(() => undefined);
		}
	} catch (error) {
		if (error instanceof Error && "code" in error) {
			if (error.code === "ENOENT") return fileChanged(changedMessage);
			if (error.code === "ELOCKED") return fileBusy(busyMessage);
		}
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error ? error.message : "Could not delete file.",
				},
			],
		};
	}
}

export function applyYamlPatch(
	source: string,
	patch: readonly YamlPatchOperation[],
): string {
	const document = parseDocument(source);

	// Fast path: single top-level string scalar update preserving surrounding bytes.
	if (patch.length === 1) {
		const single = patch[0];
		if (
			single !== undefined &&
			!("delete" in single) &&
			single.path.length === 1 &&
			typeof single.value === "string" &&
			!single.value.includes("\n") &&
			!single.value.includes("\r")
		) {
			const key = single.path[0];
			const node = document.get(key, true);
			const version = document.directives?.yaml.version ?? "1.2";

			if (
				isScalar(node) &&
				node.range &&
				(node.type === "PLAIN" ||
					node.type === "QUOTE_SINGLE" ||
					node.type === "QUOTE_DOUBLE")
			) {
				if (node.value === single.value) return source;
				const [start, end] = node.range;
				const value = stringify(single.value, {
					version,
					defaultStringType: node.type,
				}).trimEnd();
				return source.slice(0, start) + value + source.slice(end);
			}
		}
	}

	for (const operation of patch) {
		if ("delete" in operation) {
			document.deleteIn(operation.path);
		} else {
			document.setIn(operation.path, operation.value);
		}
	}

	let serialized = document.toString({ lineWidth: 0 });
	if (source.startsWith("\uFEFF")) serialized = `\uFEFF${serialized}`;
	if (!source.endsWith("\n") && serialized.endsWith("\n")) {
		serialized = serialized.slice(0, -1);
	}
	return source.includes("\r\n")
		? serialized.replaceAll("\n", "\r\n")
		: serialized;
}
