import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUpRight, CircleAlert, Pencil, RotateCw } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { renameWorkspace } from "@/workspace.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/project")({
	head: () => ({ meta: [{ title: "Project | Firewake Studio" }] }),
	component: Project,
});

function Project() {
	const workspace = RootRoute.useLoaderData();
	const [saved, setSaved] = useState(false);
	const activeTypePlugin = workspace.success
		? workspace.plugins.find((plugin) => plugin.isActiveType)
		: undefined;

	return (
		<div className="space-y-7">
			<header className="space-y-2">
				<p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
					Workspace
				</p>
				<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
					Project
				</h1>
				<p className="text-muted-foreground">
					View and manage your project details.
				</p>
			</header>
			{workspace.success ? (
				<>
					<ProjectDetails
						name={workspace.config.name}
						type={workspace.config.type}
						typeDisplayName={activeTypePlugin?.displayName}
						typeVersion={
							activeTypePlugin?.installedVersion ??
							activeTypePlugin?.declaredVersion
						}
						revision={workspace.revision}
						schemaVersion={workspace.config.schemaVersion}
						setSaved={setSaved}
					/>
					{saved && (
						<p role="status" className="text-sm text-muted-foreground">
							Project name saved.
						</p>
					)}
				</>
			) : (
				<WorkspaceIssues issues={workspace.issues} />
			)}
		</div>
	);
}

function ProjectDetails({
	name,
	type,
	typeDisplayName,
	typeVersion,
	revision,
	schemaVersion,
	setSaved,
}: {
	name: string;
	type: string | undefined;
	typeDisplayName: string | undefined;
	typeVersion: string | undefined;
	revision: string;
	schemaVersion: number;
	setSaved: (saved: boolean) => void;
}) {
	const router = useRouter();
	const rename = useServerFn(renameWorkspace);
	const [editor, setEditor] = useState<{ draft: string; revision: string }>();
	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const [error, setError] = useState<string>();
	const nameInput = useRef<HTMLInputElement>(null);
	const editButton = useRef<HTMLButtonElement>(null);
	const restoreFocus = useRef(false);
	const editing = editor !== undefined;
	const needsReload = stale || (editor && editor.revision !== revision);

	useEffect(() => {
		if (editing) nameInput.current?.focus();
		else if (restoreFocus.current) {
			editButton.current?.focus();
			restoreFocus.current = false;
		}
	}, [editing]);

	function startEditing() {
		setError(undefined);
		setStale(false);
		setSaved(false);
		setEditor({ draft: name, revision });
	}

	function stopEditing() {
		restoreFocus.current = true;
		setEditor(undefined);
		setError(undefined);
		setStale(false);
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!editor || busy || needsReload || editor.draft === name) return;
		setBusy(true);
		setError(undefined);

		try {
			const result = await rename({
				data: { name: editor.draft, revision: editor.revision },
			});
			if (!result.success) {
				setStale(
					result.issues.some(({ code }) => code === "WORKSPACE_CHANGED"),
				);
				setError(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			let refreshError: string | undefined;
			try {
				await router.invalidate({ sync: true });
			} catch {
				refreshError =
					"The name was saved, but the page could not refresh. Reload to see the latest configuration.";
			}
			stopEditing();
			setSaved(true);
			setError(refreshError);
		} catch {
			setError("Could not save the project name.");
		} finally {
			setBusy(false);
		}
	}

	async function reload() {
		setBusy(true);
		setError(undefined);
		try {
			await router.invalidate({ sync: true });
			stopEditing();
		} catch {
			setError("Could not reload the configuration.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Project details</CardTitle>
				<CardDescription>
					Settings from <code>firewake/firewake.yaml</code>
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				{editor ? (
					<form className="space-y-4" onSubmit={(event) => void save(event)}>
						<div className="max-w-sm space-y-2">
							<Label htmlFor="project-name">Project name</Label>
							<Input
								ref={nameInput}
								id="project-name"
								name="name"
								value={editor.draft}
								onChange={(event) => {
									setEditor({ ...editor, draft: event.currentTarget.value });
									if (!needsReload) setError(undefined);
								}}
								aria-describedby="project-name-hint"
								aria-invalid={Boolean(error && !needsReload)}
								readOnly={busy || Boolean(needsReload)}
								required
							/>
							<p
								id="project-name-hint"
								className="text-sm text-muted-foreground"
							>
								This does not rename the project folder.
							</p>
						</div>
						{needsReload && !error && (
							<p role="alert" className="text-sm text-muted-foreground">
								The workspace file changed. Reload it before saving.
							</p>
						)}
						<div className="flex flex-wrap gap-2">
							{needsReload ? (
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => void reload()}
								>
									<RotateCw aria-hidden="true" />
									Reload configuration
								</Button>
							) : (
								<Button type="submit" disabled={busy || editor.draft === name}>
									{busy ? "Saving…" : "Save name"}
								</Button>
							)}
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								onClick={stopEditing}
							>
								Cancel
							</Button>
						</div>
					</form>
				) : (
					<div className="flex items-start justify-between gap-4">
						<dl className="min-w-0">
							<dt className="text-sm text-muted-foreground">Project name</dt>
							<dd className="mt-1 font-medium wrap-anywhere">{name}</dd>
						</dl>
						<Button
							ref={editButton}
							type="button"
							variant="outline"
							onClick={startEditing}
						>
							<Pencil aria-hidden="true" />
							Edit name
						</Button>
					</div>
				)}
				{error && (
					<Alert variant={needsReload ? "default" : "destructive"}>
						<CircleAlert aria-hidden="true" />
						<AlertDescription className="wrap-anywhere">
							{error}
						</AlertDescription>
					</Alert>
				)}
				<dl className="flex flex-wrap items-center justify-between gap-4 border-t pt-4 text-sm">
					<dt className="text-muted-foreground">Project type</dt>
					<dd className="flex flex-wrap items-center gap-2 wrap-anywhere">
						{type ? (
							<>
								<span className="font-medium">{typeDisplayName ?? type}</span>
								{typeDisplayName && (
									<code className="text-xs text-muted-foreground">{type}</code>
								)}
								{typeVersion && <Badge variant="outline">v{typeVersion}</Badge>}
								<Badge variant="secondary">Fixed</Badge>
							</>
						) : (
							<span className="text-muted-foreground">None</span>
						)}
						<Link
							to="/plugins"
							className="inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 hover:underline"
						>
							Plugins
							<ArrowUpRight className="size-3.5" aria-hidden="true" />
						</Link>
					</dd>
				</dl>
				<dl className="flex items-center justify-between gap-4 border-t pt-4 text-sm">
					<dt className="text-muted-foreground">Schema version</dt>
					<dd className="flex items-center gap-2">
						<span>{schemaVersion}</span>
						<Badge variant="secondary">Read only</Badge>
					</dd>
				</dl>
			</CardContent>
		</Card>
	);
}
