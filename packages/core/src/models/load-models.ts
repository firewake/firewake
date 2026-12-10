import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { loadYamlFile } from "../yaml/load-yaml-file";
import type { YamlIssue } from "../yaml/parse-yaml";
import { yamlRevision } from "../yaml/update-yaml-file";
import {
	type AttributeSchemaExtension,
	composeModelSchema,
	coreModelSchema,
	type ModelConfig,
} from "./model.schema";
import { validateEntityName } from "./model-name";
import {
	MODEL_FILE_EXTENSION,
	modelFilePath,
	workspaceModelsDirectory,
} from "./model-paths";

export type ModelIssueCode =
	| YamlIssue["code"]
	| "INVALID_NAME"
	| "NAME_MISMATCH"
	| "MODELS_DIR_INVALID";

export interface ModelIssue {
	code: ModelIssueCode;
	message: string;
	filePath?: string;
	path?: readonly (string | number)[];
}

export interface LoadedModel {
	name: string;
	filePath: string;
	config: ModelConfig;
	revision: string;
}

export interface LoadModelsOptions {
	extensions?: readonly AttributeSchemaExtension[];
}

export type ModelsSnapshotResult =
	| {
			success: true;
			modelsDirectory: string;
			models: LoadedModel[];
	  }
	| {
			success: false;
			modelsDirectory: string;
			issues: ModelIssue[];
	  };

export type LoadModelsResult = ModelsSnapshotResult;

export type ModelSnapshotResult =
	| {
			success: true;
			model: LoadedModel;
	  }
	| {
			success: false;
			filePath: string;
			issues: ModelIssue[];
	  };

function hasErrorCode(error: unknown, code: string): boolean {
	return (
		error !== null &&
		typeof error === "object" &&
		"code" in error &&
		error.code === code
	);
}

function getModelSchema(options?: LoadModelsOptions) {
	return options?.extensions && options.extensions.length > 0
		? composeModelSchema(options.extensions)
		: coreModelSchema;
}

async function loadSingleModelFile(
	filePath: string,
	expectedName: string,
	options?: LoadModelsOptions,
): Promise<ModelSnapshotResult> {
	const schema = getModelSchema(options);
	const loaded = await loadYamlFile(filePath, schema);
	if (!loaded.success) {
		return {
			success: false,
			filePath,
			issues: loaded.issues.map((issue) => ({ ...issue, filePath })),
		};
	}

	const config = loaded.data as ModelConfig;
	if (config.name !== expectedName) {
		return {
			success: false,
			filePath,
			issues: [
				{
					code: "NAME_MISMATCH",
					filePath,
					path: ["name"],
					message: `Model name "${config.name}" must match filename "${expectedName}${MODEL_FILE_EXTENSION}".`,
				},
			],
		};
	}

	return {
		success: true,
		model: {
			name: config.name,
			filePath,
			config,
			revision: yamlRevision(loaded.source),
		},
	};
}

export async function readModelSnapshot(
	directory: string,
	name: string,
	options?: LoadModelsOptions,
): Promise<ModelSnapshotResult> {
	const rootDirectory = resolve(directory);
	const filePath = modelFilePath(rootDirectory, name);
	const nameCheck = validateEntityName(name);
	if (!nameCheck.success) {
		return {
			success: false,
			filePath,
			issues: nameCheck.issues.map((issue) => ({
				code: "INVALID_NAME",
				filePath,
				message: issue.message,
			})),
		};
	}

	return loadSingleModelFile(filePath, name, options);
}

export async function readModelsSnapshot(
	directory: string,
	options?: LoadModelsOptions,
): Promise<ModelsSnapshotResult> {
	const rootDirectory = resolve(directory);
	const modelsDirectory = workspaceModelsDirectory(rootDirectory);

	let entries: Dirent<string>[];
	try {
		entries = await readdir(modelsDirectory, { withFileTypes: true });
	} catch (error) {
		if (hasErrorCode(error, "ENOENT")) {
			return {
				success: true,
				modelsDirectory,
				models: [],
			};
		}

		return {
			success: false,
			modelsDirectory,
			issues: [
				{
					code: hasErrorCode(error, "ENOTDIR")
						? "MODELS_DIR_INVALID"
						: "FILE_READ_FAILED",
					filePath: modelsDirectory,
					message: hasErrorCode(error, "ENOTDIR")
						? `Models path is not a directory: ${modelsDirectory}`
						: error instanceof Error
							? error.message
							: `Failed to read models directory: ${modelsDirectory}`,
				},
			],
		};
	}

	const yamlEntries = entries
		.filter(
			(entry) =>
				(entry.isFile() || entry.isSymbolicLink()) &&
				entry.name.endsWith(MODEL_FILE_EXTENSION),
		)
		.sort((a, b) => a.name.localeCompare(b.name));

	const models: LoadedModel[] = [];
	const issues: ModelIssue[] = [];

	for (const entry of yamlEntries) {
		const filePath = join(modelsDirectory, entry.name);
		const stem = basename(entry.name, MODEL_FILE_EXTENSION);
		const result = await loadSingleModelFile(filePath, stem, options);
		if (result.success) {
			models.push(result.model);
		} else {
			issues.push(...result.issues);
		}
	}

	if (issues.length > 0) {
		return {
			success: false,
			modelsDirectory,
			issues,
		};
	}

	return {
		success: true,
		modelsDirectory,
		models,
	};
}

export async function loadModels(
	directory: string,
	options?: LoadModelsOptions,
): Promise<LoadModelsResult> {
	return readModelsSnapshot(directory, options);
}
