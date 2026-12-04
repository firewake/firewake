import { readWorkspaceSnapshot, updateWorkspaceName } from "@firewake/core";
import { getRequest } from "@tanstack/react-start/server";
import { readWorkspaceGit } from "./workspace-git.server";

function projectRoot(): string {
	const root = process.env.FIREWAKE_STUDIO_ROOT;
	if (!root) throw new Error("FIREWAKE_STUDIO_ROOT is not set.");
	return root;
}

export async function loadStudioWorkspace() {
	const result = await readWorkspaceSnapshot(projectRoot());
	return result.success
		? {
				success: true as const,
				config: result.workspace.config,
				revision: result.revision,
			}
		: { success: false as const, issues: result.issues };
}

export function loadStudioWorkspaceGit() {
	return readWorkspaceGit(projectRoot());
}

export function saveStudioWorkspaceName(data: {
	name: string;
	revision: string;
}) {
	return updateWorkspaceName({ ...data, rootDirectory: projectRoot() });
}

export function assertStudioWriteOrigin(): void {
	const request = getRequest();
	if (request.headers.get("origin") !== new URL(request.url).origin) {
		throw new Response("Studio writes require a same-origin request.", {
			status: 403,
		});
	}
}
