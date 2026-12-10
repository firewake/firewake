import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	createStudioModel,
	deleteStudioModel,
	loadStudioModels,
	updateStudioModel,
} from "./models.server";
import { assertStudioWriteOrigin } from "./workspace.server";

const revisionSchema = z.string().regex(/^[a-f0-9]{64}$/);
const patchPathSchema = z.tuple([z.string()]).rest(z.string()).readonly();

const modelPatchOperationSchema = z.union([
	z.strictObject({
		path: patchPathSchema,
		delete: z.literal(true),
	}),
	z.strictObject({
		path: patchPathSchema,
		value: z.unknown(),
	}),
]);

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
		return createStudioModel({
			name: data.name,
			...(data.description !== undefined
				? { description: data.description }
				: {}),
		});
	});

export const updateWorkspaceModel = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			revision: revisionSchema,
			patch: z.array(modelPatchOperationSchema),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return updateStudioModel(data);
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
