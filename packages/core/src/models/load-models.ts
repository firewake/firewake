import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { isFsError } from "../yaml/fs-error";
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
import { validateModelRelations } from "./validate-relations";

export type ModelIssueCode =
	| YamlIssue["code"]
	| "INVALID_NAME"
	| "NAME_MISMATCH"
	| "MODELS_DIR_INVALID"
	| "UNKNOWN_RELATION_TARGET"
	| "UNKNOWN_RELATION_INVERSE"
	| "INVALID_RELATION_INVERSE";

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
			warnings: ModelIssue[];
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

function getModelSchema(options?: LoadModelsOptions) {
	return options?.extensions && options.extensions.length > 0
		? composeModelSchema(options.extensions)
		: coreModelSchema;
}

async function loadSingleModelFile(
	filePath: string,
	expectedName: string,
	schema: ReturnType<typeof composeModelSchema>,
): Promise<ModelSnapshotResult> {
	const loaded = await loadYamlFile(filePath, schema);
	if (!loaded.success) {
		return {
			success: false,
			filePath,
			issues: loaded.issues.map((issue) => ({ ...issue, filePath })),
		};
	}

	const config = loaded.data;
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

	return loadSingleModelFile(filePath, name, getModelSchema(options));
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
		if (isFsError(error, "ENOENT")) {
			return {
				success: true,
				modelsDirectory,
				models: [],
				warnings: [],
			};
		}

		return {
			success: false,
			modelsDirectory,
			issues: [
				{
					code: isFsError(error, "ENOTDIR")
						? "MODELS_DIR_INVALID"
						: "FILE_READ_FAILED",
					filePath: modelsDirectory,
					message: isFsError(error, "ENOTDIR")
						? `Models path is not a directory: ${modelsDirectory}`
						: error instanceof Error
							? error.message
							: `Failed to read models directory: ${modelsDirectory}`,
				},
			],
		};
	}

	const schema = getModelSchema(options);
	const yamlEntries = entries
		.filter(
			(entry) => entry.isFile() && entry.name.endsWith(MODEL_FILE_EXTENSION),
		)
		.sort((a, b) => a.name.localeCompare(b.name));

	const models: LoadedModel[] = [];
	const issues: ModelIssue[] = [];

	for (const entry of yamlEntries) {
		const filePath = join(modelsDirectory, entry.name);
		const stem = basename(entry.name, MODEL_FILE_EXTENSION);
		const result = await loadSingleModelFile(filePath, stem, schema);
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

	const relationGraph = validateModelRelations(models);
	if (relationGraph.errors.length > 0) {
		return {
			success: false,
			modelsDirectory,
			issues: relationGraph.errors,
		};
	}

	return {
		success: true,
		modelsDirectory,
		models,
		warnings: relationGraph.warnings,
	};
}

export async function loadModels(
	directory: string,
	options?: LoadModelsOptions,
): Promise<LoadModelsResult> {
	return readModelsSnapshot(directory, options);
}
