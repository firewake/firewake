import { realpath } from "node:fs/promises";
import { relative } from "node:path";
import { simpleGit } from "simple-git";

type RemoteAddress = { label: string; href?: string };

export type WorkspaceGit =
	| { state: "no-repository" | "unavailable" }
	| {
			state: "repository";
			head: { branch: string } | { commit: string };
			remote: { name: string; address?: RemoteAddress } | { names: string[] };
	  };

export async function readWorkspaceGit(root: string): Promise<WorkspaceGit> {
	try {
		const git = simpleGit({
			baseDir: root,
			abort: AbortSignal.timeout(3_000),
			allowEnvironment: ["GIT_NO_LAZY_FETCH"],
		}).env({
			// Do not inherit Git overrides from the caller (for example GIT_DIR).
			...Object.fromEntries(
				Object.entries(process.env).filter(
					([key]) =>
						!/^(?:GIT_|(?:EDITOR|VISUAL|PAGER|LESS|SSH_ASKPASS)$)/i.test(key),
				),
			),
			LC_ALL: "C",
			GIT_NO_LAZY_FETCH: "1",
		});

		if (!(await git.checkIsRepo())) {
			const { installed } = await git.version();
			return { state: installed ? "no-repository" : "unavailable" };
		}

		// Worktrees and submodules use a gitfile; compare toplevel paths instead of
		// requiring a .git directory at the project root.
		const topLevel = (await git.revparse(["--show-toplevel"])).trimEnd();
		const [projectPath, worktreePath] = await Promise.all([
			realpath(root),
			realpath(topLevel),
		]);
		if (relative(projectPath, worktreePath) !== "") {
			return { state: "no-repository" };
		}

		// Read HEAD directly so a new branch is visible even before its first commit.
		const ref = await git.raw(["symbolic-ref", "--quiet", "HEAD"]);
		const head = ref.startsWith("refs/heads/")
			? { branch: ref.trimEnd().slice("refs/heads/".length) }
			: { commit: await git.revparse(["--short", "HEAD"]) };
		const remotes = await git.getRemotes(true);
		const tracked =
			"branch" in head
				? (await git.getConfig(`branch.${head.branch}.remote`)).value
				: null;
		const selected =
			remotes.find(({ name }) => name === tracked) ??
			remotes.find(({ name }) => name === "origin") ??
			(remotes.length === 1 ? remotes[0] : undefined);
		const address = selected && describeRemote(selected.refs.fetch);
		const remote = selected
			? { name: selected.name, ...(address && { address }) }
			: { names: remotes.map(({ name }) => name).sort() };

		return { state: "repository", head, remote };
	} catch {
		return { state: "unavailable" };
	}
}

const sshWebHosts = new Set(["github.com", "gitlab.com", "bitbucket.org"]);

function describeRemote(value: string): RemoteAddress | undefined {
	try {
		const url = new URL(value);
		if (url.protocol === "https:" || url.protocol === "http:") {
			url.username = "";
			url.password = "";
			url.search = "";
			url.hash = "";
			if (sshWebHosts.has(url.hostname)) {
				url.pathname = url.pathname.replace(/\.git\/?$/, "");
			}
			return { label: `${url.host}${url.pathname}`, href: url.href };
		}
		if (url.protocol === "ssh:" && url.hostname) {
			return describeSsh(url.hostname, url.pathname, url.port);
		}
	} catch {
		// Git also supports SCP-style remotes, such as git@host:owner/repository.
	}

	const scp = /^(?:[^@/\\:\s]+@)?([\w.-]{2,}):([^\\\s]+)$/.exec(value);
	if (scp?.[1] && scp[2] && !scp[2].startsWith("//")) {
		return describeSsh(scp[1], scp[2], "");
	}
}

function describeSsh(
	host: string,
	rawPath: string,
	port: string,
): RemoteAddress {
	const path = (rawPath.split(/[?#]/, 1)[0] ?? "").replace(/^\/+/, "");
	const label = `${host}${port ? `:${port}` : ""}/${path}`;
	if (
		sshWebHosts.has(host) &&
		(!port || port === "22") &&
		/^[\w.-]+(?:\/[\w.-]+)+$/.test(path) &&
		path.split("/").every((segment) => segment !== "." && segment !== "..")
	) {
		return {
			label: label.replace(/\.git$/, ""),
			href: `https://${host}/${path.replace(/\.git$/, "")}`,
		};
	}
	return { label };
}
