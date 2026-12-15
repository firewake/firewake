import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isMap, parseDocument } from "yaml";
import type { z } from "zod";

import { isFsError } from "./fs-error";
import { parseYaml, type YamlIssue } from "./parse-yaml";

export type YamlPatchOperation =
	| { path: readonly [string, ...string[]]; value: unknown }
	| {
			path: readonly [string, ...string[]];
			delete: true;
			pruneEmptyParent?: true;
	  };

export type UpdateYamlFileIssue =
	| YamlIssue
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
}

export type DeleteYamlFileResult =
	| { success: true }
	| {
			success: false;
			issues: (
				| { code: "FILE_CHANGED"; message: string }
				| { code: "WRITE_FAILED"; message: string }
			)[];
	  };

export interface DeleteYamlFileOptions {
	filePath: string;
	revision: string;
	changedMessage?: string;
}

export function yamlRevision(source: string): string {
	return createHash("sha256").update(source).digest("hex");
}

function fileChanged(message: string) {
	return {
		success: false as const,
		issues: [{ code: "FILE_CHANGED" as const, message }],
	};
}

function writeFailed(error: unknown, fallback: string) {
	return {
		success: false as const,
		issues: [
			{
				code: "WRITE_FAILED" as const,
				message: error instanceof Error ? error.message : fallback,
			},
		],
	};
}

async function readCheckedSource(
	filePath: string,
	revision: string,
	changedMessage: string,
): Promise<
	| { ok: true; source: string }
	| { ok: false; failure: ReturnType<typeof fileChanged | typeof writeFailed> }
> {
	try {
		const source = await readFile(filePath, "utf8");
		if (yamlRevision(source) !== revision) {
			return { ok: false, failure: fileChanged(changedMessage) };
		}
		return { ok: true, source };
	} catch (error) {
		if (isFsError(error, "ENOENT")) {
			return { ok: false, failure: fileChanged(changedMessage) };
		}
		return { ok: false, failure: writeFailed(error, "Could not read file.") };
	}
}

export async function updateYamlFile<T extends z.ZodType>({
	filePath,
	schema,
	patch,
	revision,
	changedMessage = "The file changed. Reload it before saving.",
}: UpdateYamlFileOptions<T>): Promise<UpdateYamlFileResult<z.output<T>>> {
	const read = await readCheckedSource(filePath, revision, changedMessage);
	if (!read.ok) return read.failure;

	const current = parseYaml(read.source, schema);
	if (!current.success) return current;
	if (patch.length === 0) {
		return { success: true, data: current.data, revision };
	}

	const updated = applyYamlPatch(read.source, patch);
	if (updated === read.source) {
		return { success: true, data: current.data, revision };
	}

	const validated = parseYaml(updated, schema);
	if (!validated.success) return validated;

	const temporary = join(dirname(filePath), `.firewake-${randomUUID()}.tmp`);
	try {
		await writeFile(temporary, updated, { encoding: "utf8", flag: "wx" });
		if ((await readFile(filePath, "utf8")) !== read.source) {
			return fileChanged(changedMessage);
		}
		await rename(temporary, filePath);
		return {
			success: true,
			data: validated.data,
			revision: yamlRevision(updated),
		};
	} catch (error) {
		if (isFsError(error, "ENOENT")) return fileChanged(changedMessage);
		return writeFailed(error, "Could not save file.");
	} finally {
		await rm(temporary, { force: true }).catch(() => undefined);
	}
}

export async function deleteYamlFile({
	filePath,
	revision,
	changedMessage = "The file changed. Reload it before deleting.",
}: DeleteYamlFileOptions): Promise<DeleteYamlFileResult> {
	const read = await readCheckedSource(filePath, revision, changedMessage);
	if (!read.ok) return read.failure;

	try {
		await unlink(filePath);
		return { success: true };
	} catch (error) {
		if (isFsError(error, "ENOENT")) return fileChanged(changedMessage);
		return writeFailed(error, "Could not delete file.");
	}
}

export function applyYamlPatch(
	source: string,
	patch: readonly YamlPatchOperation[],
): string {
	const document = parseDocument(source);

	for (const operation of patch) {
		if ("delete" in operation) {
			if (!document.hasIn(operation.path)) continue;

			document.deleteIn(operation.path);
			if (operation.pruneEmptyParent && operation.path.length > 1) {
				let parentPath = operation.path.slice(0, -1);
				while (parentPath.length > 0) {
					const parent = document.getIn(parentPath, true);
					if (isMap(parent) && parent.items.length === 0) {
						document.deleteIn(parentPath);
						parentPath = parentPath.slice(0, -1);
					} else {
						break;
					}
				}
			}
		} else {
			document.setIn(operation.path, operation.value);
		}
	}

	return document.toString({ lineWidth: 0 });
}
