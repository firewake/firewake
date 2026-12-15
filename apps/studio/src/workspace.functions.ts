import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	addStudioPlugin,
	assertStudioWriteOrigin,
	clearStudioWorkspacePluginImage,
	generateStudioWorkspace,
	installStudioPlugins,
	loadStudioGenerationPlan,
	loadStudioPluginImagePreviews,
	loadStudioWorkspace,
	loadStudioWorkspaceGit,
	removeStudioPlugin,
	saveStudioWorkspaceName,
	saveStudioWorkspacePluginConfig,
	updateStudioPlugin,
	uploadStudioWorkspacePluginImage,
} from "./workspace.server";

const revisionSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const getWorkspace = createServerFn({ method: "GET" }).handler(() =>
	loadStudioWorkspace(),
);

export const getPluginImagePreviews = createServerFn({ method: "GET" }).handler(
	() => loadStudioPluginImagePreviews(),
);

export const getWorkspaceGit = createServerFn({ method: "GET" }).handler(() =>
	loadStudioWorkspaceGit(),
);

export const getGenerationPlan = createServerFn({ method: "GET" }).handler(() =>
	loadStudioGenerationPlan(),
);

export const renameWorkspace = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			name: z.string(),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioWorkspaceName(data);
	});

export const saveWorkspacePluginConfig = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			pluginId: z.string().trim().min(1),
			values: z.record(z.string().min(1), z.string().nullable()),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioWorkspacePluginConfig(data);
	});

function parsePluginImageUploadForm(data: unknown): {
	pluginId: string;
	fieldKey: string;
	revision: string;
	file: File;
} {
	if (!(data instanceof FormData)) {
		throw new Error("Expected FormData.");
	}
	const pluginId = String(data.get("pluginId") ?? "").trim();
	const fieldKey = String(data.get("fieldKey") ?? "").trim();
	const revision = String(data.get("revision") ?? "").trim();
	const file = data.get("file");
	if (pluginId.length === 0 || fieldKey.length === 0) {
		throw new Error("pluginId and fieldKey are required.");
	}
	if (!revisionSchema.safeParse(revision).success) {
		throw new Error("Invalid workspace revision.");
	}
	if (!(file instanceof File) || file.size === 0) {
		throw new Error("Expected a non-empty image file.");
	}
	return { pluginId, fieldKey, revision, file };
}

export const uploadWorkspacePluginImage = createServerFn({ method: "POST" })
	.validator(parsePluginImageUploadForm)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return uploadStudioWorkspacePluginImage(data);
	});

export const clearWorkspacePluginImage = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			pluginId: z.string().trim().min(1),
			fieldKey: z.string().trim().min(1),
			revision: revisionSchema,
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return clearStudioWorkspacePluginImage(data);
	});

export const addWorkspacePlugin = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			spec: z.string().trim().min(1),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return addStudioPlugin(data);
	});

export const removeWorkspacePlugin = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			plugin: z.string().trim().min(1),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return removeStudioPlugin(data);
	});

export const updateWorkspacePlugin = createServerFn({ method: "POST" })
	.validator(
		z.strictObject({
			plugin: z.string().trim().min(1).optional(),
			to: z.string().trim().min(1).optional(),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return updateStudioPlugin({
			...(data.plugin !== undefined ? { plugin: data.plugin } : {}),
			...(data.to !== undefined ? { to: data.to } : {}),
		});
	});

export const installWorkspacePlugins = createServerFn({
	method: "POST",
}).handler(() => {
	assertStudioWriteOrigin();
	return installStudioPlugins();
});

export const generateWorkspaceFiles = createServerFn({
	method: "POST",
})
	.validator(
		z
			.strictObject({
				selectedTemplates: z.array(z.string().trim().min(1)).optional(),
			})
			.optional(),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return generateStudioWorkspace(
			data?.selectedTemplates !== undefined
				? { selectedTemplates: data.selectedTemplates }
				: undefined,
		);
	});
