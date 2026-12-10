import type {
	PluginOperationIssue,
	WorkspacePluginEntry,
} from "@firewake/core";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	Blocks,
	CircleAlert,
	Download,
	Plus,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
	addWorkspacePlugin,
	installWorkspacePlugins,
	removeWorkspacePlugin,
	updateWorkspacePlugin,
} from "@/workspace.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/plugins")({
	head: () => ({ meta: [{ title: "Plugins | Firewake Studio" }] }),
	component: PluginsPage,
});

function PluginsPage() {
	const workspace = RootRoute.useLoaderData();

	return (
		<div className="space-y-7">
			<header className="space-y-2">
				<p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
					Workspace
				</p>
				<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
					Plugins
				</h1>
				<p className="text-muted-foreground">
					Manage plugins declared in <code>firewake/package.json</code>.
				</p>
			</header>
			{workspace.success ? (
				<PluginsManager
					plugins={workspace.plugins}
					needsInstall={workspace.needsInstall}
					pluginIssues={workspace.pluginIssues}
				/>
			) : (
				<WorkspaceIssues issues={workspace.issues} />
			)}
		</div>
	);
}

function PluginsManager({
	plugins,
	needsInstall,
	pluginIssues,
}: {
	plugins: readonly WorkspacePluginEntry[];
	needsInstall: boolean;
	pluginIssues: readonly PluginOperationIssue[];
}) {
	const router = useRouter();
	const runAdd = useServerFn(addWorkspacePlugin);
	const runRemove = useServerFn(removeWorkspacePlugin);
	const runUpdate = useServerFn(updateWorkspacePlugin);
	const runInstall = useServerFn(installWorkspacePlugins);

	const [busyLabel, setBusyLabel] = useState<string>();
	const [statusMessage, setStatusMessage] = useState<string>();
	const [errorMessage, setErrorMessage] = useState<string>();

	const [specInput, setSpecInput] = useState("");
	const [pendingAddSpec, setPendingAddSpec] = useState<string>();
	const [pendingRemovePlugin, setPendingRemovePlugin] = useState<string>();

	const hasPluginIssues = pluginIssues.length > 0;
	const busy = busyLabel !== undefined;
	const actionsDisabled = busy || hasPluginIssues;

	async function refreshWorkspace(): Promise<void> {
		await router.invalidate({ sync: true });
	}

	function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const trimmed = specInput.trim();
		if (trimmed.length === 0 || busy) return;
		setErrorMessage(undefined);
		setStatusMessage(undefined);
		setPendingRemovePlugin(undefined);
		setPendingAddSpec(trimmed);
	}

	async function confirmAdd() {
		if (!pendingAddSpec || busy) return;
		const spec = pendingAddSpec;
		setBusyLabel(`Installing "${spec}"…`);
		setErrorMessage(undefined);
		setStatusMessage(undefined);

		try {
			const result = await runAdd({ data: { spec } });
			if (!result.success) {
				setErrorMessage(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			setPendingAddSpec(undefined);
			setSpecInput("");
			await refreshWorkspace();
			setStatusMessage(
				`Added plugin "${result.plugin.packageName}@${result.plugin.version}".`,
			);
		} catch {
			setErrorMessage(`Could not install plugin "${spec}".`);
		} finally {
			setBusyLabel(undefined);
		}
	}

	async function confirmRemove(packageName: string) {
		if (busy) return;
		setBusyLabel(`Removing "${packageName}"…`);
		setErrorMessage(undefined);
		setStatusMessage(undefined);

		try {
			const result = await runRemove({ data: { plugin: packageName } });
			if (!result.success) {
				setErrorMessage(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			setPendingRemovePlugin(undefined);
			await refreshWorkspace();
			setStatusMessage(`Removed plugin "${result.packageName}".`);
		} catch {
			setErrorMessage(`Could not remove plugin "${packageName}".`);
		} finally {
			setBusyLabel(undefined);
		}
	}

	async function handleUpdate(packageName?: string) {
		if (busy) return;
		setBusyLabel(
			packageName ? `Updating "${packageName}"…` : "Updating all plugins…",
		);
		setErrorMessage(undefined);
		setStatusMessage(undefined);
		setPendingAddSpec(undefined);
		setPendingRemovePlugin(undefined);

		try {
			const result = await runUpdate({
				data: packageName !== undefined ? { plugin: packageName } : {},
			});
			if (!result.success) {
				setErrorMessage(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await refreshWorkspace();
			if (result.updated.length === 0) {
				setStatusMessage("No plugins to update.");
			} else {
				setStatusMessage(
					`Updated ${result.updated.map((item) => `${item.packageName}@${item.installedVersion}`).join(", ")}.`,
				);
			}
		} catch {
			setErrorMessage("Could not update plugins.");
		} finally {
			setBusyLabel(undefined);
		}
	}

	async function handleInstall() {
		if (busy) return;
		setBusyLabel("Installing declared plugins…");
		setErrorMessage(undefined);
		setStatusMessage(undefined);

		try {
			const result = await runInstall();
			if (!result.success) {
				setErrorMessage(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await refreshWorkspace();
			setStatusMessage(
				result.installedCount === 0
					? "No plugins declared in this workspace."
					: `Installed ${result.installedCount} ${result.installedCount === 1 ? "plugin" : "plugins"}.`,
			);
		} catch {
			setErrorMessage("Could not install workspace plugins.");
		} finally {
			setBusyLabel(undefined);
		}
	}

	return (
		<div className="space-y-6">
			{hasPluginIssues && (
				<Alert variant="destructive">
					<CircleAlert aria-hidden="true" />
					<AlertTitle>Plugin configuration could not be read</AlertTitle>
					<AlertDescription className="flex flex-wrap items-center justify-between gap-3">
						<div className="space-y-1 wrap-anywhere">
							{pluginIssues.map((issue) => (
								<p key={`${issue.code}:${issue.message}`}>{issue.message}</p>
							))}
						</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={busy}
							onClick={() => void refreshWorkspace()}
						>
							<RefreshCw aria-hidden="true" />
							Reload
						</Button>
					</AlertDescription>
				</Alert>
			)}

			{needsInstall && !hasPluginIssues && (
				<Alert>
					<Download aria-hidden="true" />
					<AlertTitle>Plugins need to be installed locally</AlertTitle>
					<AlertDescription className="flex flex-wrap items-center justify-between gap-3">
						<span>
							One or more declared plugins are missing from{" "}
							<code>firewake/node_modules</code>.
						</span>
						<Button
							type="button"
							size="sm"
							disabled={busy}
							onClick={() => void handleInstall()}
						>
							<Download aria-hidden="true" />
							Install plugins
						</Button>
					</AlertDescription>
				</Alert>
			)}

			{busyLabel && (
				<p role="status" className="text-sm text-muted-foreground">
					{busyLabel}
				</p>
			)}

			{statusMessage && !busyLabel && (
				<p role="status" className="text-sm text-muted-foreground">
					{statusMessage}
				</p>
			)}

			{errorMessage && (
				<Alert variant="destructive">
					<CircleAlert aria-hidden="true" />
					<AlertDescription className="wrap-anywhere">
						{errorMessage}
					</AlertDescription>
				</Alert>
			)}

			<Card>
				<CardHeader>
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<CardTitle className="flex items-center gap-2">
								<Blocks
									className="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
								Configured plugins
							</CardTitle>
							<CardDescription>
								The project type is fixed at workspace creation. Integration
								plugins can be added or removed anytime.
							</CardDescription>
						</div>
						<div className="flex flex-wrap gap-2">
							{plugins.length > 0 && (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={busy}
									onClick={() => void handleUpdate()}
								>
									<RefreshCw aria-hidden="true" />
									Update all
								</Button>
							)}
						</div>
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
					{hasPluginIssues ? (
						<p className="text-sm text-muted-foreground">
							Fix <code>firewake/package.json</code> and click Reload to manage
							plugins.
						</p>
					) : plugins.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							No plugins are configured in this workspace yet.
						</p>
					) : (
						<ul className="divide-y">
							{plugins.map((plugin) => {
								const confirmingRemove =
									pendingRemovePlugin === plugin.packageName;

								return (
									<li
										key={plugin.packageName}
										className="space-y-3 py-4 first:pt-0 last:pb-0"
									>
										<div className="flex flex-wrap items-start justify-between gap-4">
											<div className="min-w-0 space-y-1">
												<div className="flex flex-wrap items-center gap-2">
													<span className="font-medium wrap-anywhere">
														{plugin.displayName ?? plugin.packageName}
													</span>
													<Badge variant="outline">
														v{plugin.installedVersion ?? plugin.declaredVersion}
													</Badge>
													{plugin.isActiveType ? (
														<Badge variant="secondary">Project type</Badge>
													) : plugin.kind ? (
														<Badge variant="secondary">{plugin.kind}</Badge>
													) : null}
													{plugin.installed ? (
														plugin.invalidMessage ? (
															<Badge variant="destructive">Invalid</Badge>
														) : (
															<Badge className="bg-green-100 text-green-800">
																Installed
															</Badge>
														)
													) : (
														<Badge variant="outline">Not installed</Badge>
													)}
												</div>
												<p className="text-xs text-muted-foreground wrap-anywhere">
													<code>{plugin.packageName}</code>
													{plugin.id ? ` · id: ${plugin.id}` : ""}
												</p>
												{plugin.description && (
													<p className="text-sm text-muted-foreground">
														{plugin.description}
													</p>
												)}
												{plugin.invalidMessage && (
													<p className="text-sm text-destructive wrap-anywhere">
														{plugin.invalidMessage}
													</p>
												)}
											</div>
											<div className="flex flex-wrap items-center gap-2">
												<Button
													type="button"
													variant="outline"
													size="sm"
													disabled={busy}
													onClick={() => void handleUpdate(plugin.packageName)}
												>
													<RefreshCw aria-hidden="true" />
													Update
												</Button>
												{!plugin.isActiveType && (
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={busy}
														onClick={() => {
															setErrorMessage(undefined);
															setPendingAddSpec(undefined);
															setPendingRemovePlugin(plugin.packageName);
														}}
													>
														<Trash2 aria-hidden="true" />
														Remove
													</Button>
												)}
											</div>
										</div>
										{confirmingRemove && (
											<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3 text-sm">
												<span>
													Remove integration plugin{" "}
													<code>{plugin.packageName}</code> from this workspace?
												</span>
												<div className="flex gap-2">
													<Button
														type="button"
														variant="destructive"
														size="sm"
														disabled={busy}
														onClick={() =>
															void confirmRemove(plugin.packageName)
														}
													>
														Confirm remove
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="sm"
														disabled={busy}
														onClick={() => setPendingRemovePlugin(undefined)}
													>
														Cancel
													</Button>
												</div>
											</div>
										)}
									</li>
								);
							})}
						</ul>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<Plus className="size-4 text-muted-foreground" aria-hidden="true" />
						Add integration plugin
					</CardTitle>
					<CardDescription>
						Install a Firewake integration plugin from npm by package name.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<form
						className="flex flex-wrap items-end gap-3"
						onSubmit={handleAddSubmit}
					>
						<div className="min-w-64 flex-1 space-y-2">
							<Label htmlFor="plugin-spec">Plugin package name</Label>
							<Input
								id="plugin-spec"
								name="spec"
								placeholder="@firewake/plugin-supabase"
								value={specInput}
								onChange={(event) => {
									setSpecInput(event.currentTarget.value);
									setPendingAddSpec(undefined);
								}}
								disabled={actionsDisabled}
								required
							/>
						</div>
						<Button
							type="submit"
							disabled={actionsDisabled || specInput.trim().length === 0}
						>
							<Plus aria-hidden="true" />
							Add plugin
						</Button>
					</form>
					{pendingAddSpec && (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3 text-sm">
							<span className="wrap-anywhere">
								Install package <code>{pendingAddSpec}</code> into{" "}
								<code>firewake/package.json</code> using npm (lifecycle scripts
								disabled)?
							</span>
							<div className="flex gap-2">
								<Button
									type="button"
									size="sm"
									disabled={busy}
									onClick={() => void confirmAdd()}
								>
									Confirm install
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={busy}
									onClick={() => setPendingAddSpec(undefined)}
								>
									Cancel
								</Button>
							</div>
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
