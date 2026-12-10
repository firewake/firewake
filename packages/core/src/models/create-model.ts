import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { stringify } from "yaml";

import { yamlRevision } from "../yaml/update-yaml-file";
import type { LoadedModel } from "./load-models";
import { coreModelSchema, type ModelConfig } from "./model.schema";
import { validateEntityName } from "./model-name";
import { modelFilePath, workspaceModelsDirectory } from "./model-paths";

export type CreateModelIssueCode =
	| "INVALID_NAME"
	| "MODEL_EXISTS"
	| "INVALID_SCHEMA"
	| "WRITE_FAILED";

export interface CreateModelIssue {
	code: CreateModelIssueCode;
	message: string;
	path?: readonly (string | number)[];
}

export interface CreateModelOptions {
	rootDirectory: string;
	name: string;
	description?: string;
}

export type CreateModelResult =
	| {
			success: true;
			model: LoadedModel;
	  }
	| {
			success: false;
			filePath: string;
			issues: CreateModelIssue[];
	  };

function hasErrorCode(error: unknown, code: string): boolean {
	return (
		error !== null &&
		typeof error === "object" &&
		"code" in error &&
		error.code === code
	);
}

export async function createModel(
	options: CreateModelOptions,
): Promise<CreateModelResult> {
	const rootDirectory = resolve(options.rootDirectory);
	const name = options.name.trim();
	const filePath = modelFilePath(rootDirectory, name);

	const nameCheck = validateEntityName(name);
	if (!nameCheck.success) {
		return {
			success: false,
			filePath,
			issues: nameCheck.issues.map((issue) => ({
				code: "INVALID_NAME",
				path: ["name"],
				message: issue.message,
			})),
		};
	}

	const trimmedDescription = options.description?.trim();
	const starter: ModelConfig = {
		schemaVersion: 1,
		name,
		...(trimmedDescription && trimmedDescription.length > 0
			? { description: trimmedDescription }
			: {}),
		attributes: {
			id: {
				type: "string",
				required: true,
				unique: true,
			},
		},
	};

	const validated = coreModelSchema.safeParse(starter);
	if (!validated.success) {
		return {
			success: false,
			filePath,
			issues: validated.error.issues.map((issue) => ({
				code: "INVALID_SCHEMA",
				message: issue.message,
			})),
		};
	}

	const serialized = stringify(validated.data);

	try {
		await mkdir(workspaceModelsDirectory(rootDirectory), { recursive: true });
		await writeFile(filePath, serialized, { encoding: "utf8", flag: "wx" });
	} catch (error) {
		if (hasErrorCode(error, "EEXIST")) {
			return {
				success: false,
				filePath,
				issues: [
					{
						code: "MODEL_EXISTS",
						message: `Model "${name}" already exists at ${filePath}.`,
					},
				],
			};
		}

		return {
			success: false,
			filePath,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error
							? error.message
							: `Could not create model at ${filePath}.`,
				},
			],
		};
	}

	return {
		success: true,
		model: {
			name: validated.data.name,
			filePath,
			config: validated.data,
			revision: yamlRevision(serialized),
		},
	};
}
