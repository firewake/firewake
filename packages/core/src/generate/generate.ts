import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import {
	type GenerationIssue,
	type GenerationWarning,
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
			warnings: GenerationWarning[];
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
			if (file.kind === "asset") {
				await copyFile(file.sourcePath, file.absolutePath);
			} else {
				await writeFile(file.absolutePath, file.content, "utf8");
			}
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

	// Sibling cleanup runs only after every planned write succeeds so a mid-batch
	// failure cannot leave templates pointing at already-deleted assets.
	for (const file of writtenFiles) {
		for (const stalePath of file.cleanupPaths ?? []) {
			await rm(stalePath, { force: true }).catch(() => undefined);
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
