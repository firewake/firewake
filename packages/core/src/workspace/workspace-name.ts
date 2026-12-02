import validateNpmPackageName from "validate-npm-package-name";
import { z } from "zod";

export interface WorkspaceNameValidationFailure {
	message: string;
}

export type WorkspaceNameValidationResult =
	| { success: true }
	| { success: false; issues: WorkspaceNameValidationFailure[] };

function hasPathSeparator(name: string): boolean {
	return name.includes("/") || name.includes("\\");
}

function isWindowsReservedName(name: string): boolean {
	return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(name);
}

function messageForInvalidPackageName(name: string): string {
	if (name.length === 0) {
		return "Workspace name must not be empty.";
	}

	if (name !== name.trim()) {
		return "Workspace name must not have leading or trailing whitespace.";
	}

	if (hasPathSeparator(name)) {
		return "Workspace name must be a single folder name without path separators.";
	}

	if (name.endsWith(".")) {
		return "Workspace name must not end with a period.";
	}

	if (isWindowsReservedName(name)) {
		return "Workspace name must not use a Windows reserved device name.";
	}

	if (name !== name.toLowerCase()) {
		return "Workspace name must be lowercase.";
	}

	return "Workspace name must be a valid npm package name.";
}

export function validateWorkspaceName(
	name: string,
): WorkspaceNameValidationResult {
	if (hasPathSeparator(name)) {
		return {
			success: false,
			issues: [
				{
					message:
						"Workspace name must be a single folder name without path separators.",
				},
			],
		};
	}

	if (name.endsWith(".")) {
		return {
			success: false,
			issues: [{ message: "Workspace name must not end with a period." }],
		};
	}

	if (isWindowsReservedName(name)) {
		return {
			success: false,
			issues: [
				{
					message:
						"Workspace name must not use a Windows reserved device name.",
				},
			],
		};
	}

	const result = validateNpmPackageName(name);

	if (!result.validForNewPackages) {
		return {
			success: false,
			issues: [{ message: messageForInvalidPackageName(name) }],
		};
	}

	return { success: true };
}

export const workspaceNameSchema = z.string().superRefine((name, context) => {
	const result = validateWorkspaceName(name);

	if (!result.success) {
		context.addIssue({
			code: z.ZodIssueCode.custom,
			message:
				result.issues[0]?.message ??
				"Workspace name must be a valid npm package name.",
		});
	}
});
