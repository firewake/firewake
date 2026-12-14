import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	addStudioPlugin,
	assertStudioWriteOrigin,
	generateStudioWorkspace,
	installStudioPlugins,
	loadStudioGenerationPlan,
	loadStudioWorkspace,
	loadStudioWorkspaceGit,
	removeStudioPlugin,
	saveStudioWorkspaceName,
	saveStudioWorkspacePluginConfig,
	updateStudioPlugin,
} from "./workspace.server";

export const getWorkspace = createServerFn({ method: "GET" }).handler(() =>
	loadStudioWorkspace(),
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
			revision: z.string().regex(/^[a-f0-9]{64}$/),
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
			revision: z.string().regex(/^[a-f0-9]{64}$/),
		}),
	)
	.handler(({ data }) => {
		assertStudioWriteOrigin();
		return saveStudioWorkspacePluginConfig(data);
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
		return generateStudioWorkspace(data);
	});
