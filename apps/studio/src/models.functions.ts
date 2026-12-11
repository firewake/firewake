import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	createStudioModel,
	deleteStudioModel,
	loadStudioModels,
	removeStudioModelAttribute,
	removeStudioModelRelation,
	saveStudioModelAttribute,
	saveStudioModelDescription,
	saveStudioModelRelation,
} from "./models.server";
import { assertStudioWriteOrigin } from "./workspace.server";

const revisionSchema = z.string().regex(/^[a-f0-9]{64}$/);

const attributeInputSchema = z.strictObject({
	type: z.enum(["string", "number", "boolean", "date", "enum", "json"]),
	required: z.boolean().optional(),
	unique: z.boolean().optional(),
	description: z.string().optional(),
	default: z.union([z.string(), z.number(), z.boolean()]).optional(),
	values: z.array(z.string()).optional(),
});

const relationInputSchema = z.strictObject({
	type: z.enum(["one-to-one", "one-to-many", "many-to-one", "many-to-many"]),
	target: z.string().trim().min(1),
	required: z.boolean().optional(),
	onDelete: z.enum(["cascade", "restrict", "setNull"]).optional(),
	through: z.string().optional(),
	inverse: z.string().optional(),
	description: z.string().optional(),
});

export type StudioAttributeInput = z.infer<typeof attributeInputSchema>;
export type StudioRelationInput = z.infer<typeof relationInputSchema>;

export const getModels = createServerFn({ method: "GET" }).handler(() =>
	loadStudioModels(),
);

export const createWorkspaceModel = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			description: z.string().optional(),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return createStudioModel(data);
	});

export const saveModelDescription = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			description: z.string().optional(),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioModelDescription(data);
	});

export const saveModelAttribute = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			attributeName: z.string(),
			attribute: attributeInputSchema,
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioModelAttribute(data);
	});

export const deleteModelAttribute = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			attributeName: z.string(),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return removeStudioModelAttribute(data);
	});

export const saveModelRelation = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			relationName: z.string(),
			relation: relationInputSchema,
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioModelRelation(data);
	});

export const deleteModelRelation = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			relationName: z.string(),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return removeStudioModelRelation(data);
	});

export const deleteWorkspaceModel = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return deleteStudioModel(data);
	});
