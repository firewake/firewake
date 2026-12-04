import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type FormEvent, useState } from "react";
import { getWorkspace, renameWorkspace } from "../workspace.functions";

export const Route = createFileRoute("/")({
	loader: () => getWorkspace(),
	component: WorkspacePage,
});

type Feedback = { kind: "success" | "error"; message: string };

function WorkspacePage() {
	const workspace = Route.useLoaderData();
	const router = useRouter();
	const [feedback, setFeedback] = useState<Feedback>();

	return (
		<main>
			<header>
				<p className="eyebrow">Firewake Studio</p>
				<h1>Workspace</h1>
				<p className="muted">
					Manage <code>firewake/firewake.yaml</code> in your local project.
				</p>
			</header>
			{workspace.success ? (
				<section className="panel" aria-labelledby="workspace-settings">
					<h2 id="workspace-settings">Project settings</h2>
					<p className="muted">
						Schema version: {workspace.config.schemaVersion} · Configuration is
						valid
					</p>
					<WorkspaceNameForm
						key={workspace.revision}
						name={workspace.config.name}
						revision={workspace.revision}
						setFeedback={setFeedback}
					/>
				</section>
			) : (
				<section className="panel" aria-labelledby="validation-issues">
					<h2 id="validation-issues">Workspace validation failed</h2>
					<ul>
						{[...new Set(workspace.issues.map((issue) => issue.message))].map(
							(message) => (
								<li key={message}>{message}</li>
							),
						)}
					</ul>
					<button type="button" onClick={() => void router.invalidate()}>
						Reload configuration
					</button>
				</section>
			)}
			{feedback && (
				<p
					role={feedback.kind === "error" ? "alert" : "status"}
					className={feedback.kind}
				>
					{feedback.message}
				</p>
			)}
		</main>
	);
}

function WorkspaceNameForm({
	name,
	revision,
	setFeedback,
}: {
	name: string;
	revision: string;
	setFeedback: (feedback: Feedback | undefined) => void;
}) {
	const [draft, setDraft] = useState(name);
	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const router = useRouter();
	const rename = useServerFn(renameWorkspace);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setFeedback(undefined);
		try {
			const result = await rename({ data: { name: draft, revision } });
			if (!result.success) {
				setStale(
					result.issues.some((issue) => issue.code === "WORKSPACE_CHANGED"),
				);
				setFeedback({
					kind: "error",
					message: result.issues.map((issue) => issue.message).join(" "),
				});
				return;
			}
			setFeedback({ kind: "success", message: "Project name saved." });
			await router.invalidate();
		} catch {
			setFeedback({
				kind: "error",
				message: "Could not save the project name.",
			});
		} finally {
			setBusy(false);
		}
	}

	async function reload() {
		setBusy(true);
		setFeedback(undefined);
		try {
			await router.invalidate();
			setStale(false);
		} catch {
			setFeedback({
				kind: "error",
				message: "Could not reload the configuration.",
			});
		} finally {
			setBusy(false);
		}
	}

	return (
		<form onSubmit={save}>
			<label htmlFor="project-name">Project name</label>
			<input
				id="project-name"
				name="name"
				value={draft}
				onChange={(event) => setDraft(event.currentTarget.value)}
				disabled={busy}
				required
			/>
			<p className="muted">
				Changing this name does not rename the project folder.
			</p>
			<div className="actions">
				<button type="submit" disabled={busy || stale || draft === name}>
					Save name
				</button>
				{stale && (
					<button type="button" disabled={busy} onClick={() => void reload()}>
						Reload configuration
					</button>
				)}
			</div>
		</form>
	);
}
