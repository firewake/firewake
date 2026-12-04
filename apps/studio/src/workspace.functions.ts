import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	assertStudioWriteOrigin,
	loadStudioWorkspace,
	loadStudioWorkspaceGit,
	saveStudioWorkspaceName,
} from "./workspace.server";

export const getWorkspace = createServerFn({ method: "GET" }).handler(() =>
	loadStudioWorkspace(),
);

export const getWorkspaceGit = createServerFn({ method: "GET" }).handler(() =>
	loadStudioWorkspaceGit(),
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
