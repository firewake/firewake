import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { ModelIssue } from "../models/load-models";
import {
	type GenerationIssue,
	type PlanGenerationOptions,
	type PlannedGeneratedFile,
	type PlannedTemplateSummary,
	planGeneration,
} from "./plan";

export type GeneratedFileSummary = Omit<PlannedGeneratedFile, "sourcePath">;

export type GenerateWorkspaceOptions = PlanGenerationOptions;

export type GenerateWorkspaceResult =
	| {
			success: true;
			templates: PlannedTemplateSummary[];
			files: GeneratedFileSummary[];
			pluginCount: number;
			templateCount: number;
			modelCount: number;
			warnings: ModelIssue[];
	  }
	| {
			success: false;
			issues: GenerationIssue[];
	  };

export async function generateWorkspace(
	options: GenerateWorkspaceOptions,
): Promise<GenerateWorkspaceResult> {
	const plan = await planGeneration(options);
	if (!plan.success) {
		return { success: false, issues: plan.issues };
	}

	const writtenFiles: GeneratedFileSummary[] = [];

	for (const file of plan.files) {
		try {
			await mkdir(dirname(file.absolutePath), { recursive: true });
			await writeFile(file.absolutePath, file.content, "utf8");
			const { sourcePath: _sourcePath, ...summary } = file;
			writtenFiles.push(summary);
		} catch (error) {
			return {
				success: false,
				issues: [
					{
						code: "WRITE_FAILED",
						message:
							error instanceof Error
								? `Failed to write "${file.relativePath}": ${error.message}`
								: `Failed to write "${file.relativePath}".`,
						filePath: file.absolutePath,
						pluginId: file.pluginId,
						templateId: file.templateId,
					},
				],
			};
		}
	}

	return {
		success: true,
		templates: plan.templates,
		files: writtenFiles,
		pluginCount: plan.pluginCount,
		templateCount: plan.templateCount,
		modelCount: plan.modelCount,
		warnings: plan.warnings,
	};
}
