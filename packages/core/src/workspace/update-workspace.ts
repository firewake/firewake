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
import { workspaceSchema } from "./workspace.schema";
import { workspaceConfigPath } from "./workspace-paths";

export interface UpdateWorkspaceNameOptions {
	rootDirectory: string;
	name: string;
	revision: string;
}

export type UpdateWorkspaceNameResult =
	| { success: true; name: string; revision: string }
	| {
			success: false;
			issues: Array<
				| YamlIssue
				| {
						code: "WORKSPACE_BUSY" | "WORKSPACE_CHANGED" | "WRITE_FAILED";
						message: string;
				  }
			>;
	  };

export async function updateWorkspaceName({
	rootDirectory,
	name,
	revision,
}: UpdateWorkspaceNameOptions): Promise<UpdateWorkspaceNameResult> {
	try {
		const configPath = workspaceConfigPath(await realpath(rootDirectory));
		return await writeWorkspaceName(configPath, name, revision);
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

function workspaceChanged(): UpdateWorkspaceNameResult {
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

async function writeWorkspaceName(
	configPath: string,
	name: string,
	revision: string,
): Promise<UpdateWorkspaceNameResult> {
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
		if (current.data.name === name) return { success: true, name, revision };

		const updated = replaceName(source, name);
		const validated = parseYaml(updated, workspaceSchema);
		if (!validated.success) return validated;
		if (validated.data.name !== name) {
			throw new Error("Could not encode the project name in YAML.");
		}

		const temporary = join(directory, `.firewake-${randomUUID()}.tmp`);
		try {
			await writeFile(temporary, updated, { flag: "wx", mode: file.mode });
			await checkFile();
			// Other Firewake writers take the lock; external editors may not.
			if ((await readFile(configPath, "utf8")) !== source)
				return workspaceChanged();
			if (compromised) throw compromised;
			await rename(temporary, configPath);
			return { success: true, name, revision: workspaceRevision(updated) };
		} finally {
			await rm(temporary, { force: true }).catch(() => undefined);
		}
	} finally {
		// If cleanup fails, the lock expires. A committed save is still successful.
		await release().catch(() => undefined);
	}
}

function replaceName(source: string, name: string): string {
	const document = parseDocument(source);
	const node = document.get("name", true);
	const version = document.directives?.yaml.version ?? "1.2";

	// Replace just the value when possible, preserving all surrounding bytes.
	if (
		isScalar(node) &&
		node.range &&
		(node.type === "PLAIN" ||
			node.type === "QUOTE_SINGLE" ||
			node.type === "QUOTE_DOUBLE") &&
		!name.includes("\n") &&
		!name.includes("\r")
	) {
		const [start, end] = node.range;
		const value = stringify(name, {
			version,
			defaultStringType: node.type,
		}).trimEnd();
		return source.slice(0, start) + value + source.slice(end);
	}

	// For block scalars or aliases, let the YAML library update the document.
	document.set("name", name);
	let serialized = document.toString({ lineWidth: 0 });
	if (source.startsWith("\uFEFF")) serialized = `\uFEFF${serialized}`;
	if (!source.endsWith("\n") && serialized.endsWith("\n"))
		serialized = serialized.slice(0, -1);
	return source.includes("\r\n")
		? serialized.replaceAll("\n", "\r\n")
		: serialized;
}
