import type {
	PluginOperationIssue,
	WorkspacePluginEntry,
} from "@firewake/core";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	Blocks,
	Box,
	CircleAlert,
	Download,
	Info,
	Layers,
	Lock,
	Plus,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TableSearch,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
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

	if (!workspace.success) {
		return (
			<div className="space-y-6">
				<header className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Extensions
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Plugins
					</h1>
				</header>
				<WorkspaceIssues issues={workspace.issues} />
			</div>
		);
	}

	return (
		<PluginsManager
			plugins={workspace.plugins}
			needsInstall={workspace.needsInstall}
			pluginIssues={workspace.pluginIssues}
		/>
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
	const toast = useToast();
	const runAdd = useServerFn(addWorkspacePlugin);
	const runRemove = useServerFn(removeWorkspacePlugin);
	const runUpdate = useServerFn(updateWorkspacePlugin);
	const runInstall = useServerFn(installWorkspacePlugins);

	const [busyLabel, setBusyLabel] = useState<string>();
	const [updatingPlugin, setUpdatingPlugin] = useState<string>();

	const [addDialogOpen, setAddDialogOpen] = useState(false);
	const [specInput, setSpecInput] = useState("");
	const [addError, setAddError] = useState<string>();
	const [removeTarget, setRemoveTarget] = useState<WorkspacePluginEntry>();
	const [searchQuery, setSearchQuery] = useState("");

	const normalizedSearch = searchQuery.trim().toLowerCase();
	const filteredPlugins = normalizedSearch
		? plugins.filter(
				(plugin) =>
					plugin.packageName.toLowerCase().includes(normalizedSearch) ||
					(plugin.displayName?.toLowerCase().includes(normalizedSearch) ??
						false),
			)
		: plugins;

	const hasPluginIssues = pluginIssues.length > 0;
	const busy = busyLabel !== undefined;
	const actionsDisabled = busy || hasPluginIssues;

	async function refreshWorkspace(): Promise<void> {
		await router.invalidate({ sync: true });
	}

	async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const spec = specInput.trim();
		if (spec.length === 0 || busy) return;

		setBusyLabel(`Installing "${spec}"…`);
		setAddError(undefined);

		try {
			const result = await runAdd({ data: { spec } });
			if (!result.success) {
				setAddError(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			setAddDialogOpen(false);
			setSpecInput("");
			await refreshWorkspace();
			toast.success(
				`Added plugin "${result.plugin.packageName}@${result.plugin.version}".`,
			);
		} catch {
			setAddError(`Could not install plugin "${spec}".`);
		} finally {
			setBusyLabel(undefined);
		}
	}

	async function confirmRemove(packageName: string) {
		if (busy) return;
		setBusyLabel(`Removing "${packageName}"…`);

		try {
			const result = await runRemove({ data: { plugin: packageName } });
			if (!result.success) {
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			setRemoveTarget(undefined);
			await refreshWorkspace();
			toast.success(`Removed plugin "${result.packageName}".`);
		} catch {
			toast.error(`Could not remove plugin "${packageName}".`);
		} finally {
			setBusyLabel(undefined);
		}
	}

	async function handleUpdate(packageName?: string) {
		if (busy) return;
		setBusyLabel(
			packageName ? `Updating "${packageName}"…` : "Updating all plugins…",
		);
		setUpdatingPlugin(packageName ?? "__all__");

		try {
			const result = await runUpdate({
				data: packageName !== undefined ? { plugin: packageName } : {},
			});
			if (!result.success) {
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await refreshWorkspace();
			if (result.updated.length === 0) {
				toast.success("All plugins are already up to date.");
			} else {
				toast.success(
					`Updated ${result.updated.map((item) => `${item.packageName}@${item.installedVersion}`).join(", ")}.`,
				);
			}
		} catch {
			toast.error("Could not update plugins.");
		} finally {
			setBusyLabel(undefined);
			setUpdatingPlugin(undefined);
		}
	}

	async function handleInstall() {
		if (busy) return;
		setBusyLabel("Installing declared plugins…");

		try {
			const result = await runInstall();
			if (!result.success) {
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await refreshWorkspace();
			toast.success(
				result.installedCount === 0
					? "No plugins declared in this workspace."
					: `Installed ${result.installedCount} ${result.installedCount === 1 ? "plugin" : "plugins"}.`,
			);
		} catch {
			toast.error("Could not install workspace plugins.");
		} finally {
			setBusyLabel(undefined);
		}
	}

	return (
		<div className="space-y-6">
			<header className="flex flex-wrap items-start justify-between gap-4 border-b pb-6">
				<div className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Extensions
					</p>
					<div className="flex items-center gap-2.5">
						<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
							Plugins
						</h1>
						{!hasPluginIssues && (
							<span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
								{plugins.length}
							</span>
						)}
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{plugins.length > 0 && !hasPluginIssues && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={busy}
							onClick={() => void handleUpdate()}
						>
							<RefreshCw
								className={
									updatingPlugin === "__all__"
										? "motion-safe:animate-spin"
										: undefined
								}
								aria-hidden="true"
							/>
							Update all
						</Button>
					)}
					<Button
						type="button"
						size="sm"
						disabled={actionsDisabled}
						onClick={() => {
							setAddError(undefined);
							setAddDialogOpen(true);
						}}
					>
						<Plus aria-hidden="true" />
						Add integration plugin
					</Button>
				</div>
			</header>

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
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/8 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
					<div className="flex items-center gap-2.5">
						<Download className="size-4 shrink-0" aria-hidden="true" />
						<span className="font-medium">
							Plugins need to be installed locally
						</span>
					</div>
					<Button
						type="button"
						size="sm"
						disabled={busy}
						onClick={() => void handleInstall()}
					>
						<Download aria-hidden="true" />
						Install plugins
					</Button>
				</div>
			)}

			{hasPluginIssues ? (
				<div className="rounded-xl border border-dashed bg-surface/40 px-6 py-10 text-center text-sm text-muted-foreground">
					Fix <code>firewake/package.json</code> and click{" "}
					<strong className="font-medium text-foreground">Reload</strong> to
					manage plugins.
				</div>
			) : plugins.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-surface/40 px-6 py-16 text-center">
					<div className="grid size-11 place-items-center rounded-xl border bg-card text-muted-foreground shadow-2xs">
						<Blocks className="size-5" aria-hidden="true" />
					</div>
					<p className="text-sm font-medium">
						No plugins are configured in this workspace yet.
					</p>
					<Button
						type="button"
						size="sm"
						onClick={() => {
							setAddError(undefined);
							setAddDialogOpen(true);
						}}
					>
						<Plus aria-hidden="true" />
						Add integration plugin
					</Button>
				</div>
			) : (
				<div className="space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<TableSearch
							value={searchQuery}
							onChange={setSearchQuery}
							placeholder="Filter plugins…"
							ariaLabel="Filter plugins by name"
						/>
						{normalizedSearch && (
							<span className="text-xs text-muted-foreground tabular-nums">
								{filteredPlugins.length} of {plugins.length}
							</span>
						)}
					</div>
					<Table className="min-w-[48rem] table-fixed">
						<colgroup>
							<col />
							<col className="w-[15%]" />
							<col className="w-[13%]" />
							<col className="w-[16%]" />
							<col className="w-24" />
						</colgroup>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Plugin</TableHead>
								<TableHead>Kind</TableHead>
								<TableHead>Version</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filteredPlugins.length === 0 ? (
								<TableRow className="hover:bg-transparent">
									<TableCell
										colSpan={5}
										className="py-8 text-center text-xs text-muted-foreground"
									>
										No plugins matching &ldquo;{searchQuery.trim()}&rdquo;.
									</TableCell>
								</TableRow>
							) : (
								filteredPlugins.map((plugin) => {
									const status = !plugin.installed
										? "missing"
										: plugin.invalidMessage
											? "invalid"
											: "ok";
									const version =
										plugin.installedVersion ?? plugin.declaredVersion;
									const isUpdatingThis = updatingPlugin === plugin.packageName;

									return (
										<TableRow key={plugin.packageName}>
											<TableCell>
												<div className="flex items-start gap-3">
													<span
														className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border ${
															plugin.isActiveType
																? "border-brand/25 bg-brand/10 text-brand"
																: "border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400"
														}`}
													>
														{plugin.isActiveType ? (
															<Layers className="size-4" aria-hidden="true" />
														) : (
															<Box className="size-4" aria-hidden="true" />
														)}
													</span>
													<div className="min-w-0 space-y-0.5">
														<div className="flex items-center gap-1.5">
															<span className="font-medium text-foreground wrap-anywhere">
																{plugin.displayName ?? plugin.packageName}
															</span>
															{plugin.id && (
																<Tooltip>
																	<TooltipTrigger asChild>
																		<span className="inline-flex cursor-default text-muted-foreground/60 hover:text-muted-foreground">
																			<Info
																				className="size-3.5"
																				aria-hidden="true"
																			/>
																		</span>
																	</TooltipTrigger>
																	<TooltipContent>
																		id:{" "}
																		<code className="font-mono">
																			{plugin.id}
																		</code>
																	</TooltipContent>
																</Tooltip>
															)}
														</div>
														<p className="font-mono text-xs text-muted-foreground wrap-anywhere">
															{plugin.packageName}
														</p>
														{plugin.description && (
															<p className="pt-0.5 text-xs text-muted-foreground">
																{plugin.description}
															</p>
														)}
														{plugin.invalidMessage && (
															<p className="pt-0.5 text-xs text-destructive wrap-anywhere">
																{plugin.invalidMessage}
															</p>
														)}
													</div>
												</div>
											</TableCell>

											<TableCell className="whitespace-nowrap">
												{plugin.isActiveType ? (
													<Tooltip>
														<TooltipTrigger asChild>
															<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-brand/25 bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
																<Lock className="size-3" aria-hidden="true" />
																Project type
															</span>
														</TooltipTrigger>
														<TooltipContent>
															Fixed after workspace creation
														</TooltipContent>
													</Tooltip>
												) : (
													<span className="inline-flex items-center rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-muted-foreground capitalize">
														{plugin.kind ?? "integration"}
													</span>
												)}
											</TableCell>

											<TableCell className="whitespace-nowrap">
												<Tooltip>
													<TooltipTrigger asChild>
														<code className="cursor-default rounded-md bg-muted/80 px-2 py-0.5 font-mono text-xs text-foreground tabular-nums">
															v{version}
														</code>
													</TooltipTrigger>
													<TooltipContent>
														{plugin.installedVersion
															? `Installed ${plugin.installedVersion} · Declared ${plugin.declaredVersion}`
															: `Declared ${plugin.declaredVersion}`}
													</TooltipContent>
												</Tooltip>
											</TableCell>

											<TableCell className="whitespace-nowrap">
												{status === "ok" ? (
													<span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
														<span
															className="size-1.5 rounded-full bg-emerald-500"
															aria-hidden="true"
														/>
														Installed
													</span>
												) : status === "missing" ? (
													<span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
														<span
															className="size-1.5 rounded-full bg-amber-500"
															aria-hidden="true"
														/>
														Not installed
													</span>
												) : (
													<Tooltip>
														<TooltipTrigger asChild>
															<span className="inline-flex cursor-default items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-400">
																<span
																	className="size-1.5 rounded-full bg-rose-500"
																	aria-hidden="true"
																/>
																Invalid
															</span>
														</TooltipTrigger>
														<TooltipContent>
															{plugin.invalidMessage}
														</TooltipContent>
													</Tooltip>
												)}
											</TableCell>

											<TableCell className="text-right whitespace-nowrap">
												<div className="inline-flex items-center gap-1">
													<Tooltip>
														<TooltipTrigger asChild>
															<Button
																type="button"
																variant="ghost"
																size="icon-xs"
																disabled={busy}
																aria-label={`Update ${plugin.packageName}`}
																onClick={() =>
																	void handleUpdate(plugin.packageName)
																}
																className="text-muted-foreground hover:text-foreground"
															>
																<RefreshCw
																	className={`size-3.5 ${isUpdatingThis ? "motion-safe:animate-spin" : ""}`}
																	aria-hidden="true"
																/>
															</Button>
														</TooltipTrigger>
														<TooltipContent>Update plugin</TooltipContent>
													</Tooltip>

													{!plugin.isActiveType && (
														<Tooltip>
															<TooltipTrigger asChild>
																<Button
																	type="button"
																	variant="ghost"
																	size="icon-xs"
																	disabled={busy}
																	aria-label={`Remove ${plugin.packageName}`}
																	onClick={() => setRemoveTarget(plugin)}
																	className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
																>
																	<Trash2
																		className="size-3.5"
																		aria-hidden="true"
																	/>
																</Button>
															</TooltipTrigger>
															<TooltipContent>Remove plugin</TooltipContent>
														</Tooltip>
													)}
												</div>
											</TableCell>
										</TableRow>
									);
								})
							)}
						</TableBody>
					</Table>
				</div>
			)}

			<Dialog
				open={addDialogOpen}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setAddDialogOpen(false);
						setAddError(undefined);
					} else if (open) {
						setAddDialogOpen(true);
					}
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Add integration plugin</DialogTitle>
					</DialogHeader>

					<form
						className="space-y-4"
						onSubmit={(event) => void handleAddSubmit(event)}
					>
						<div className="space-y-1.5">
							<Label htmlFor="plugin-spec">Package name</Label>
							<Input
								id="plugin-spec"
								name="spec"
								placeholder="@firewake/plugin-supabase"
								value={specInput}
								onChange={(event) => {
									setSpecInput(event.currentTarget.value);
									setAddError(undefined);
								}}
								disabled={busy}
								autoFocus
								className="font-mono"
								required
							/>
						</div>

						{addError && (
							<Alert variant="destructive">
								<CircleAlert aria-hidden="true" />
								<AlertDescription className="wrap-anywhere">
									{addError}
								</AlertDescription>
							</Alert>
						)}

						<DialogFooter>
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								onClick={() => {
									setAddDialogOpen(false);
									setAddError(undefined);
								}}
							>
								Cancel
							</Button>
							<Button
								type="submit"
								disabled={busy || specInput.trim().length === 0}
							>
								<Download aria-hidden="true" />
								{busy ? "Installing…" : "Install"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<Dialog
				open={removeTarget !== undefined}
				onOpenChange={(open) => {
					if (!open && !busy) setRemoveTarget(undefined);
				}}
			>
				<DialogContent>
					{removeTarget && (
						<>
							<DialogHeader>
								<DialogTitle>Remove plugin?</DialogTitle>
								<DialogDescription>
									Removes{" "}
									<code className="text-xs">{removeTarget.packageName}</code>{" "}
									from this workspace.
								</DialogDescription>
							</DialogHeader>

							<DialogFooter>
								<Button
									type="button"
									variant="ghost"
									disabled={busy}
									onClick={() => setRemoveTarget(undefined)}
								>
									Cancel
								</Button>
								<Button
									type="button"
									variant="destructive"
									disabled={busy}
									onClick={() => void confirmRemove(removeTarget.packageName)}
								>
									{busy ? "Removing…" : "Remove"}
								</Button>
							</DialogFooter>
						</>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
