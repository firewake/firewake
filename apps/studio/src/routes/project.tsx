import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ArrowRight,
	FileCode2,
	Layers,
	Lock,
	Pencil,
	RotateCw,
} from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { PluginConfigSection } from "@/components/plugin-config-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { getPluginImagePreviews, renameWorkspace } from "@/workspace.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/project")({
	head: () => ({ meta: [{ title: "Project | Firewake Studio" }] }),
	loader: () => getPluginImagePreviews(),
	component: Project,
});

function Project() {
	const workspace = RootRoute.useLoaderData();
	const imagePreviews = Route.useLoaderData();
	const activeTypePlugin = workspace.success
		? workspace.plugins.find((plugin) => plugin.isActiveType)
		: undefined;
	const projectPluginSections = workspace.success
		? workspace.plugins.flatMap((plugin) => {
				if (!plugin.installed || !plugin.id || !plugin.config) return [];
				const fields = plugin.config.fields.filter(
					(field) => field.studio?.placement === "project",
				);
				if (fields.length === 0) return [];
				return [
					{
						pluginId: plugin.id,
						pluginPackage: plugin.packageName,
						pluginDisplayName: plugin.displayName ?? plugin.packageName,
						fields,
						savedValues: workspace.config.plugins?.[plugin.id],
						imagePreviews: imagePreviews[plugin.id],
					},
				];
			})
		: [];

	return (
		<div className="space-y-6">
			<header className="space-y-1 border-b pb-6">
				<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
					Workspace
				</p>
				<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
					Project
				</h1>
			</header>

			{workspace.success ? (
				<div className="space-y-4">
					<ProjectDetails
						name={workspace.config.name}
						type={workspace.config.type}
						typeDisplayName={activeTypePlugin?.displayName}
						typeVersion={
							activeTypePlugin?.installedVersion ??
							activeTypePlugin?.declaredVersion
						}
						revision={workspace.revision}
					/>
					{projectPluginSections.map((section) => (
						<PluginConfigSection
							key={section.pluginId}
							pluginId={section.pluginId}
							pluginPackage={section.pluginPackage}
							pluginDisplayName={section.pluginDisplayName}
							fields={section.fields}
							savedValues={section.savedValues}
							imagePreviews={section.imagePreviews}
							revision={workspace.revision}
						/>
					))}
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface/50 px-5 py-3 text-xs text-muted-foreground">
						<span className="inline-flex items-center gap-1.5 font-mono">
							<FileCode2 className="size-3.5" aria-hidden="true" />
							firewake/firewake.yaml
						</span>
						<Tooltip>
							<TooltipTrigger asChild>
								<span className="inline-flex cursor-default items-center gap-1.5">
									<Lock className="size-3 opacity-70" aria-hidden="true" />
									<span>Schema v{workspace.config.schemaVersion}</span>
								</span>
							</TooltipTrigger>
							<TooltipContent>Read-only schema version</TooltipContent>
						</Tooltip>
					</div>
				</div>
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
}: {
	name: string;
	type: string | undefined;
	typeDisplayName: string | undefined;
	typeVersion: string | undefined;
	revision: string;
}) {
	const router = useRouter();
	const toast = useToast();
	const rename = useServerFn(renameWorkspace);
	const [editor, setEditor] = useState<{ draft: string; revision: string }>();
	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const nameInput = useRef<HTMLInputElement>(null);
	const editTrigger = useRef<HTMLButtonElement>(null);
	const restoreFocus = useRef(false);
	const editing = editor !== undefined;
	const needsReload = stale || (editor && editor.revision !== revision);

	useEffect(() => {
		if (editing) nameInput.current?.focus();
		else if (restoreFocus.current) {
			editTrigger.current?.focus();
			restoreFocus.current = false;
		}
	}, [editing]);

	function startEditing() {
		setStale(false);
		setEditor({ draft: name, revision });
	}

	function stopEditing() {
		restoreFocus.current = true;
		setEditor(undefined);
		setStale(false);
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!editor || busy || needsReload) return;
		if (editor.draft === name) {
			stopEditing();
			return;
		}

		setBusy(true);

		try {
			const result = await rename({
				data: { name: editor.draft, revision: editor.revision },
			});
			if (!result.success) {
				setStale(
					result.issues.some(({ code }) => code === "WORKSPACE_CHANGED"),
				);
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			try {
				await router.invalidate({ sync: true });
			} catch {
				toast.error("Name saved, but could not refresh the page.");
				stopEditing();
				return;
			}
			stopEditing();
			toast.success("Project name saved.");
		} catch {
			toast.error("Could not save the project name.");
		} finally {
			setBusy(false);
		}
	}

	async function reload() {
		setBusy(true);
		try {
			await router.invalidate({ sync: true });
			stopEditing();
		} catch {
			toast.error("Could not reload the configuration.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<section className="divide-y divide-border/70 overflow-hidden rounded-xl border bg-card">
			<div className="grid gap-3 p-5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
				<div>
					<p className="text-sm font-medium text-foreground">Project name</p>
					<p className="text-xs text-muted-foreground">
						Does not rename the folder
					</p>
				</div>

				<div className="min-w-0">
					{editor ? (
						<form
							className="flex flex-wrap items-center gap-2"
							onSubmit={(event) => void save(event)}
						>
							<Input
								ref={nameInput}
								id="project-name"
								name="name"
								aria-label="Project name"
								value={editor.draft}
								onChange={(event) =>
									setEditor({ ...editor, draft: event.currentTarget.value })
								}
								onKeyDown={(event) => {
									if (event.key === "Escape") stopEditing();
								}}
								readOnly={busy || Boolean(needsReload)}
								required
								className="max-w-sm flex-1"
							/>
							{needsReload ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={busy}
									onClick={() => void reload()}
								>
									<RotateCw aria-hidden="true" />
									Reload
								</Button>
							) : (
								<Button
									type="submit"
									size="sm"
									disabled={busy || editor.draft.trim().length === 0}
								>
									{busy ? "Saving…" : "Save"}
								</Button>
							)}
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busy}
								onClick={stopEditing}
							>
								Cancel
							</Button>
						</form>
					) : (
						<button
							ref={editTrigger}
							type="button"
							onClick={startEditing}
							className="group -ml-2 inline-flex max-w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted/60"
						>
							<span className="text-base font-semibold wrap-anywhere">
								{name}
							</span>
							<Pencil
								className="size-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-foreground"
								aria-hidden="true"
							/>
						</button>
					)}
				</div>
			</div>

			<div className="grid gap-3 p-5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center">
				<div className="flex items-center gap-1.5">
					<p className="text-sm font-medium text-foreground">Project type</p>
					{type && (
						<Tooltip>
							<TooltipTrigger asChild>
								<span className="inline-flex cursor-default text-muted-foreground/60 hover:text-muted-foreground">
									<Lock className="size-3" aria-hidden="true" />
								</span>
							</TooltipTrigger>
							<TooltipContent>Fixed after workspace creation</TooltipContent>
						</Tooltip>
					)}
				</div>

				<div className="flex flex-wrap items-center justify-between gap-4">
					{type ? (
						<div className="flex flex-wrap items-center gap-2">
							<span className="grid size-6 shrink-0 place-items-center rounded-md border border-brand/25 bg-brand/10 text-brand">
								<Layers className="size-3.5" aria-hidden="true" />
							</span>
							<span className="font-medium wrap-anywhere">
								{typeDisplayName ?? type}
							</span>
							{typeDisplayName && (
								<code className="font-mono text-xs text-muted-foreground">
									{type}
								</code>
							)}
							{typeVersion && (
								<code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
									v{typeVersion}
								</code>
							)}
						</div>
					) : (
						<span className="text-sm text-muted-foreground">None</span>
					)}

					<Button asChild variant="outline" size="sm">
						<Link to="/plugins">
							Manage plugins
							<ArrowRight aria-hidden="true" />
						</Link>
					</Button>
				</div>
			</div>
		</section>
	);
}
