import { randomUUID } from "node:crypto";
import {
	lstat,
	readFile,
	realpath,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { lock } from "proper-lockfile";
import { isScalar, parseDocument, stringify } from "yaml";
import { parseYaml, type YamlIssue } from "../yaml/parse-yaml";
import { workspaceRevision } from "./load-workspace";
import { type WorkspaceConfig, workspaceSchema } from "./workspace.schema";
import { workspaceConfigPath } from "./workspace-paths";

export type WorkspacePatchOperation =
	| { path: readonly [string, ...string[]]; value: unknown }
	| { path: readonly [string, ...string[]]; delete: true };

export interface UpdateWorkspaceOptions {
	rootDirectory: string;
	patch: readonly WorkspacePatchOperation[];
	revision: string;
}

export type UpdateWorkspaceIssue =
	| YamlIssue
	| {
			code: "WORKSPACE_BUSY" | "WORKSPACE_CHANGED" | "WRITE_FAILED";
			message: string;
	  };

export type UpdateWorkspaceResult =
	| { success: true; config: WorkspaceConfig; revision: string }
	| { success: false; issues: UpdateWorkspaceIssue[] };

export interface UpdateWorkspaceNameOptions {
	rootDirectory: string;
	name: string;
	revision: string;
}

export type UpdateWorkspaceNameResult =
	| { success: true; name: string; revision: string }
	| { success: false; issues: UpdateWorkspaceIssue[] };

export async function updateWorkspace({
	rootDirectory,
	patch,
	revision,
}: UpdateWorkspaceOptions): Promise<UpdateWorkspaceResult> {
	try {
		const configPath = workspaceConfigPath(await realpath(rootDirectory));
		return await writeWorkspacePatch(configPath, patch, revision);
	} catch (error) {
		if (error instanceof Error && "code" in error) {
			if (error.code === "ENOENT") return workspaceChanged();
			if (error.code === "ELOCKED") {
				return {
					success: false,
					issues: [
						{
							code: "WORKSPACE_BUSY",
							message: "Another Firewake process is saving. Try again.",
						},
					],
				};
			}
		}
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error
							? error.message
							: "Could not save workspace.",
				},
			],
		};
	}
}

export async function updateWorkspaceName({
	rootDirectory,
	name,
	revision,
}: UpdateWorkspaceNameOptions): Promise<UpdateWorkspaceNameResult> {
	const result = await updateWorkspace({
		rootDirectory,
		patch: [{ path: ["name"], value: name }],
		revision,
	});

	if (!result.success) return result;
	return {
		success: true,
		name: result.config.name,
		revision: result.revision,
	};
}

function workspaceChanged(): UpdateWorkspaceResult {
	return {
		success: false,
		issues: [
			{
				code: "WORKSPACE_CHANGED",
				message: "The workspace file changed. Reload it before saving.",
			},
		],
	};
}

async function writeWorkspacePatch(
	configPath: string,
	patch: readonly WorkspacePatchOperation[],
	revision: string,
): Promise<UpdateWorkspaceResult> {
	const directory = dirname(configPath);
	const checkFile = async () => {
		const configDirectory = await lstat(directory);
		const file = await lstat(configPath);
		if (!configDirectory.isDirectory() || !file.isFile()) {
			throw new Error(
				"Cannot edit a linked or non-regular workspace configuration.",
			);
		}
		return file;
	};

	await checkFile();
	let compromised: Error | undefined;
	const release = await lock(configPath, {
		realpath: false,
		retries: { retries: 3, minTimeout: 50 },
		onCompromised: (error) => {
			compromised = error;
		},
	});
	try {
		const file = await checkFile();
		const source = await readFile(configPath, "utf8");
		if (workspaceRevision(source) !== revision) return workspaceChanged();

		const current = parseYaml(source, workspaceSchema);
		if (!current.success) return current;
		if (patch.length === 0) {
			return { success: true, config: current.data, revision };
		}

		const updated = applyPatch(source, patch);
		if (updated === source) {
			return { success: true, config: current.data, revision };
		}

		const validated = parseYaml(updated, workspaceSchema);
		if (!validated.success) return validated;

		const temporary = join(directory, `.firewake-${randomUUID()}.tmp`);
		try {
			await writeFile(temporary, updated, { flag: "wx", mode: file.mode });
			await checkFile();
			// Other Firewake writers take the lock; external editors may not.
			if ((await readFile(configPath, "utf8")) !== source)
				return workspaceChanged();
			if (compromised) throw compromised;
			await rename(temporary, configPath);
			return {
				success: true,
				config: validated.data,
				revision: workspaceRevision(updated),
			};
		} finally {
			await rm(temporary, { force: true }).catch(() => undefined);
		}
	} finally {
		// If cleanup fails, the lock expires. A committed save is still successful.
		await release().catch(() => undefined);
	}
}

function applyPatch(
	source: string,
	patch: readonly WorkspacePatchOperation[],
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
	if (!source.endsWith("\n") && serialized.endsWith("\n"))
		serialized = serialized.slice(0, -1);
	return source.includes("\r\n")
		? serialized.replaceAll("\n", "\r\n")
		: serialized;
}
