import { realpath } from "node:fs/promises";
import { deleteYamlFile } from "../yaml/update-yaml-file";
import { validateEntityName } from "./model-name";
import { modelFilePath } from "./model-paths";

export interface DeleteModelOptions {
	rootDirectory: string;
	name: string;
	revision: string;
}

export interface DeleteModelIssue {
	code: "INVALID_NAME" | "MODEL_BUSY" | "MODEL_CHANGED" | "WRITE_FAILED";
	message: string;
}

export type DeleteModelResult =
	| { success: true; name: string; filePath: string }
	| { success: false; issues: DeleteModelIssue[] };

export async function deleteModel({
	rootDirectory,
	name,
	revision,
}: DeleteModelOptions): Promise<DeleteModelResult> {
	const nameCheck = validateEntityName(name);
	if (!nameCheck.success) {
		return {
			success: false,
			issues: nameCheck.issues.map((issue) => ({
				code: "INVALID_NAME",
				message: issue.message,
			})),
		};
	}

	let filePath: string;
	try {
		filePath = modelFilePath(await realpath(rootDirectory), name);
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") {
			return {
				success: false,
				issues: [
					{
						code: "MODEL_CHANGED",
						message: `Model "${name}" changed. Reload it before deleting.`,
					},
				],
			};
		}
		return {
			success: false,
			issues: [
				{
					code: "WRITE_FAILED",
					message:
						error instanceof Error ? error.message : "Could not delete model.",
				},
			],
		};
	}

	const result = await deleteYamlFile({
		filePath,
		revision,
		changedMessage: `Model "${name}" changed. Reload it before deleting.`,
		busyMessage: "Another Firewake process is saving. Try again.",
	});

	if (!result.success) {
		return {
			success: false,
			issues: result.issues.map((issue) => ({
				code:
					issue.code === "FILE_BUSY"
						? "MODEL_BUSY"
						: issue.code === "FILE_CHANGED"
							? "MODEL_CHANGED"
							: "WRITE_FAILED",
				message: issue.message,
			})),
		};
	}

	return {
		success: true,
		name,
		filePath,
	};
}
