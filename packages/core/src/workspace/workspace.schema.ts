import { isValidNpmPackageName } from "@firewake/sdk";
import { z } from "zod";

import { workspaceNameSchema } from "./workspace-name";

export const workspaceTypeSchema = z.string().superRefine((value, context) => {
	if (value.length === 0) {
		context.addIssue({
			code: "custom",
			message: "Workspace type must not be empty.",
		});
		return;
	}

	if (value !== value.trim()) {
		context.addIssue({
			code: "custom",
			message: "Workspace type must not have leading or trailing whitespace.",
		});
		return;
	}

	if (!isValidNpmPackageName(value)) {
		context.addIssue({
			code: "custom",
			message:
				'Workspace type must be a valid npm package name (for example "@firewake/plugin-nextjs").',
		});
	}
});

export const workspaceSchema = z.strictObject({
	schemaVersion: z.literal(1),
	name: workspaceNameSchema,
	type: workspaceTypeSchema.optional(),
});

export type WorkspaceConfig = z.infer<typeof workspaceSchema>;
