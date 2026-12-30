import { randomUUID } from "node:crypto";
import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { isFsError } from "../yaml/fs-error";
import {
	type GenerationIssue,
	type GenerationWarning,
	type PlanGenerationOptions,
	type PlanGenerationResult,
	type PlannedGeneratedFile,
	type PlannedTemplateSummary,
	planGeneration,
} from "./plan";
import { verifyTargetUnchanged } from "./target-file";

export type GeneratedFileSummary = Omit<
	PlannedGeneratedFile,
	"sourcePath" | "baseRevision"
>;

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

export type SuccessfulGenerationPlan = Extract<
	PlanGenerationResult,
	{ success: true }
>;

function targetIssue(
	file: PlannedGeneratedFile,
	code: GenerationIssue["code"],
	message: string,
): GenerationIssue {
	return {
		code,
		message,
		filePath: file.absolutePath,
		pluginId: file.pluginId,
		templateId: file.templateId,
	};
}

async function verifyPlannedTemplateTarget(
	file: PlannedGeneratedFile,
): Promise<GenerationIssue | null> {
	if (file.kind !== "template" || file.baseRevision === undefined) {
		return null;
	}

	const result = await verifyTargetUnchanged({
		relativePath: file.relativePath,
		absolutePath: file.absolutePath,
		baseRevision: file.baseRevision,
	});
	return result.success ? null : targetIssue(file, result.code, result.message);
}

async function writeTemplateFileChecked(
	file: PlannedGeneratedFile,
): Promise<GenerationIssue | null> {
	await mkdir(dirname(file.absolutePath), { recursive: true });

	if (file.baseRevision === null) {
		try {
			await writeFile(file.absolutePath, file.content, {
				encoding: "utf8",
				flag: "wx",
			});
			return null;
		} catch (error) {
			if (isFsError(error, "EEXIST")) {
				return targetIssue(
					file,
					"TARGET_FILE_CHANGED",
					`Target file "${file.relativePath}" was created after generation planning. Re-run generation to avoid overwriting changes.`,
				);
			}
			throw error;
		}
	}

	const temporary = join(
		dirname(file.absolutePath),
		`.firewake-gen-${randomUUID()}.tmp`,
	);
	try {
		await writeFile(temporary, file.content, { encoding: "utf8", flag: "wx" });
		const conflict = await verifyPlannedTemplateTarget(file);
		if (conflict !== null) {
			return conflict;
		}
		await rename(temporary, file.absolutePath);
		return null;
	} finally {
		await rm(temporary, { force: true }).catch(() => undefined);
	}
}

export async function applyGenerationPlan(
	plan: SuccessfulGenerationPlan,
): Promise<GenerateWorkspaceResult> {
	// Pre-flight check all template targets before touching disk so a concurrent
	// modification that already exists at write start aborts without writing.
	// A later failure can still leave earlier files from this batch updated.
	const preflightIssues: GenerationIssue[] = [];
	for (const file of plan.files) {
		const issue = await verifyPlannedTemplateTarget(file);
		if (issue !== null) {
			preflightIssues.push(issue);
		}
	}
	if (preflightIssues.length > 0) {
		return { success: false, issues: preflightIssues };
	}

	const writtenFiles: GeneratedFileSummary[] = [];

	for (const file of plan.files) {
		try {
			if (file.kind === "asset") {
				await mkdir(dirname(file.absolutePath), { recursive: true });
				await copyFile(file.sourcePath, file.absolutePath);
			} else {
				const issue = await writeTemplateFileChecked(file);
				if (issue !== null) {
					return { success: false, issues: [issue] };
				}
			}
			const {
				sourcePath: _sourcePath,
				baseRevision: _baseRevision,
				...summary
			} = file;
			writtenFiles.push(summary);
		} catch (error) {
			return {
				success: false,
				issues: [
					targetIssue(
						file,
						"WRITE_FAILED",
						error instanceof Error
							? `Failed to write "${file.relativePath}": ${error.message}`
							: `Failed to write "${file.relativePath}".`,
					),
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

export async function generateWorkspace(
	options: GenerateWorkspaceOptions,
): Promise<GenerateWorkspaceResult> {
	const plan = await planGeneration(options);
	if (!plan.success) {
		return { success: false, issues: plan.issues };
	}

	return applyGenerationPlan(plan);
}
