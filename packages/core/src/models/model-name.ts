import { z } from "zod";

export const ENTITY_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const ATTRIBUTE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_-]*$/;

const WINDOWS_RESERVED_NAME_PATTERN =
	/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export interface EntityNameValidationFailure {
	message: string;
}

export type EntityNameValidationResult =
	| { success: true }
	| { success: false; issues: EntityNameValidationFailure[] };

export function validateEntityName(name: string): EntityNameValidationResult {
	if (name.length === 0) {
		return {
			success: false,
			issues: [{ message: "Entity name must not be empty." }],
		};
	}

	if (name !== name.trim()) {
		return {
			success: false,
			issues: [
				{
					message: "Entity name must not have leading or trailing whitespace.",
				},
			],
		};
	}

	if (name.includes("/") || name.includes("\\")) {
		return {
			success: false,
			issues: [
				{
					message: "Entity name must not contain path separators.",
				},
			],
		};
	}

	if (WINDOWS_RESERVED_NAME_PATTERN.test(name)) {
		return {
			success: false,
			issues: [
				{
					message: "Entity name must not use a Windows reserved device name.",
				},
			],
		};
	}

	if (!ENTITY_NAME_PATTERN.test(name)) {
		return {
			success: false,
			issues: [
				{
					message:
						'Entity name must be lowercase kebab-case starting with a letter (for example "product" or "blog-post").',
				},
			],
		};
	}

	return { success: true };
}

export const entityNameSchema = z
	.string()
	.regex(
		ENTITY_NAME_PATTERN,
		'Entity name must be lowercase kebab-case starting with a letter (for example "product" or "blog-post").',
	)
	.superRefine((name, context) => {
		if (WINDOWS_RESERVED_NAME_PATTERN.test(name)) {
			context.addIssue({
				code: "custom",
				message: "Entity name must not use a Windows reserved device name.",
			});
		}
	});

export const attributeNameSchema = z
	.string()
	.regex(
		ATTRIBUTE_NAME_PATTERN,
		'Attribute name must start with a letter or underscore and contain only letters, digits, underscores, or hyphens (for example "title" or "created_at").',
	);
