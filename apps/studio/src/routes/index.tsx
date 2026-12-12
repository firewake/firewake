import { createFileRoute, Link } from "@tanstack/react-router";
import {
	AlertTriangle,
	ArrowRight,
	Blocks,
	Box,
	CheckCircle2,
	CircleAlert,
	Database,
	Download,
	FileCode2,
	Layers,
	Plus,
	SlidersHorizontal,
	Table2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { WorkspaceGit } from "@/components/workspace-git";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { getWorkspaceGit } from "@/workspace.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/")({
	loader: () => getWorkspaceGit(),
	component: Dashboard,
});

function Dashboard() {
	const workspace = RootRoute.useLoaderData();
	const git = Route.useLoaderData();

	const activeTypePlugin = workspace.success
		? workspace.plugins.find((plugin) => plugin.isActiveType)
		: undefined;

	return (
		<div className="space-y-8">
			<header className="space-y-4">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="min-w-0 space-y-1">
						<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
							Workspace
						</p>
						<div className="flex flex-wrap items-center gap-3">
							<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl wrap-anywhere">
								{workspace.success ? workspace.config.name : "Dashboard"}
							</h1>
							{workspace.success && (
								<div className="flex items-center gap-2">
									<Tooltip>
										<TooltipTrigger asChild>
											<span className="inline-flex cursor-default items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
												<CheckCircle2 className="size-3.5" aria-hidden="true" />
												Valid
											</span>
										</TooltipTrigger>
										<TooltipContent side="bottom">
											<p className="font-mono text-[11px]">
												firewake/firewake.yaml · v
												{workspace.config.schemaVersion}
											</p>
										</TooltipContent>
									</Tooltip>
									{workspace.hasModelWarnings && (
										<Tooltip>
											<TooltipTrigger asChild>
												<Link
													to="/models"
													search={{}}
													className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-500/15 dark:text-amber-300"
												>
													<AlertTriangle
														className="size-3.5"
														aria-hidden="true"
													/>
													Relation warnings
												</Link>
											</TooltipTrigger>
											<TooltipContent side="bottom">
												One or more relations reference missing targets
											</TooltipContent>
										</Tooltip>
									)}
								</div>
							)}
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						{workspace.success && (
							<Button asChild variant="outline" size="sm">
								<Link to="/generate">
									<FileCode2 aria-hidden="true" />
									Generate
								</Link>
							</Button>
						)}
						<Button asChild variant="outline" size="sm">
							<Link to="/project">
								<SlidersHorizontal aria-hidden="true" />
								Project
							</Link>
						</Button>
						{workspace.success && !workspace.hasModelIssues && (
							<Button asChild size="sm">
								<Link to="/models" search={{ new: true }}>
									<Plus aria-hidden="true" />
									New entity
								</Link>
							</Button>
						)}
					</div>
				</div>

				{workspace.success && (
					<div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border bg-surface/60 px-4 py-3">
						<div className="flex items-center gap-2 text-sm">
							<span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
								<Layers className="size-3.5" aria-hidden="true" />
								Type
							</span>
							{workspace.config.type ? (
								<Tooltip>
									<TooltipTrigger asChild>
										<Link
											to="/plugins"
											className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-background px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:border-brand/40 hover:text-brand"
										>
											<span>
												{activeTypePlugin?.displayName ?? workspace.config.type}
											</span>
											{activeTypePlugin && (
												<span className="font-mono text-[11px] text-muted-foreground tabular-nums">
													v
													{activeTypePlugin.installedVersion ??
														activeTypePlugin.declaredVersion}
												</span>
											)}
										</Link>
									</TooltipTrigger>
									<TooltipContent side="bottom">
										<p className="font-mono text-[11px]">
											{workspace.config.type}
										</p>
									</TooltipContent>
								</Tooltip>
							) : (
								<span className="text-xs text-muted-foreground">None</span>
							)}
						</div>

						<div
							className="hidden h-4 w-px bg-border sm:block"
							aria-hidden="true"
						/>

						<WorkspaceGit initialSnapshot={git} />
					</div>
				)}
			</header>

			{!workspace.success ? (
				<WorkspaceIssues issues={workspace.issues} />
			) : (
				<div className="grid items-start gap-6 lg:grid-cols-2">
					<section className="overflow-hidden rounded-xl border bg-card">
						<div className="flex items-center justify-between gap-3 border-b bg-surface/60 px-4 py-3">
							<div className="flex items-center gap-2">
								<Database
									className="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
								<h2 className="text-sm font-semibold">Models</h2>
								<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
									{workspace.models.length}
								</span>
							</div>
							<Link
								to="/models"
								search={{}}
								className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
							>
								View all
								<ArrowRight className="size-3" aria-hidden="true" />
							</Link>
						</div>

						{workspace.hasModelIssues ? (
							<div className="flex items-center justify-between gap-3 p-4 text-sm">
								<div className="flex items-center gap-2.5 text-destructive">
									<CircleAlert className="size-4 shrink-0" aria-hidden="true" />
									<span>Model validation failed</span>
								</div>
								<Button asChild variant="outline" size="xs">
									<Link to="/models" search={{}}>
										Inspect
									</Link>
								</Button>
							</div>
						) : workspace.models.length === 0 ? (
							<div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
								<div className="grid size-9 place-items-center rounded-lg border bg-surface text-muted-foreground">
									<Database className="size-4" aria-hidden="true" />
								</div>
								<p className="text-sm font-medium">No entity models yet</p>
								<Button asChild variant="outline" size="sm">
									<Link to="/models" search={{ new: true }}>
										<Plus aria-hidden="true" />
										Create entity
									</Link>
								</Button>
							</div>
						) : (
							<ul className="divide-y divide-border/70">
								{workspace.models.map((model) => (
									<li key={model.name}>
										<Link
											to="/models/$name"
											params={{ name: model.name }}
											className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
										>
											<div className="flex min-w-0 items-center gap-3">
												<span className="grid size-7 shrink-0 place-items-center rounded-md border border-border/70 bg-surface text-muted-foreground transition-colors group-hover:border-brand/30 group-hover:text-brand">
													<Table2 className="size-3.5" aria-hidden="true" />
												</span>
												<div className="min-w-0">
													<p className="truncate font-mono text-sm font-medium text-foreground">
														{model.name}
													</p>
													{model.description && (
														<p className="truncate text-xs text-muted-foreground">
															{model.description}
														</p>
													)}
												</div>
											</div>
											<div className="flex shrink-0 items-center gap-2">
												{model.warningCount > 0 && (
													<Tooltip>
														<TooltipTrigger asChild>
															<span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 tabular-nums dark:text-amber-300">
																<AlertTriangle
																	className="size-3"
																	aria-hidden="true"
																/>
																{model.warningCount}
															</span>
														</TooltipTrigger>
														<TooltipContent>
															{model.warningCount}{" "}
															{model.warningCount === 1
																? "relation warning"
																: "relation warnings"}
														</TooltipContent>
													</Tooltip>
												)}
												<span className="rounded-md bg-muted/80 px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
													{model.attributeCount}{" "}
													{model.attributeCount === 1 ? "field" : "fields"}
													{model.relationCount > 0
														? ` · ${model.relationCount} ${model.relationCount === 1 ? "rel" : "rels"}`
														: ""}
												</span>
												<ArrowRight
													className="size-3.5 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
													aria-hidden="true"
												/>
											</div>
										</Link>
									</li>
								))}
							</ul>
						)}
					</section>

					<section className="overflow-hidden rounded-xl border bg-card">
						<div className="flex items-center justify-between gap-3 border-b bg-surface/60 px-4 py-3">
							<div className="flex items-center gap-2">
								<Blocks
									className="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
								<h2 className="text-sm font-semibold">Plugins</h2>
								{workspace.pluginIssues.length === 0 && (
									<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
										{workspace.plugins.length}
									</span>
								)}
							</div>
							<Link
								to="/plugins"
								className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
							>
								Manage
								<ArrowRight className="size-3" aria-hidden="true" />
							</Link>
						</div>

						{workspace.pluginIssues.length > 0 ? (
							<div className="flex items-center justify-between gap-3 p-4 text-sm">
								<div className="flex items-center gap-2.5 text-destructive">
									<CircleAlert className="size-4 shrink-0" aria-hidden="true" />
									<span className="font-medium">Invalid configuration</span>
								</div>
								<Button asChild variant="outline" size="xs">
									<Link to="/plugins">Inspect</Link>
								</Button>
							</div>
						) : (
							<>
								{workspace.needsInstall && (
									<div className="flex items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/8 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
										<span className="flex items-center gap-2 font-medium">
											<Download
												className="size-3.5 shrink-0"
												aria-hidden="true"
											/>
											Install required for declared plugins
										</span>
										<Link
											to="/plugins"
											className="font-medium underline underline-offset-4 hover:opacity-80"
										>
											Install
										</Link>
									</div>
								)}

								{workspace.plugins.length === 0 ? (
									<div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
										<div className="grid size-9 place-items-center rounded-lg border bg-surface text-muted-foreground">
											<Blocks className="size-4" aria-hidden="true" />
										</div>
										<p className="text-sm font-medium">No plugins configured</p>
										<Button asChild variant="outline" size="sm">
											<Link to="/plugins">
												<Plus aria-hidden="true" />
												Add plugin
											</Link>
										</Button>
									</div>
								) : (
									<ul className="divide-y divide-border/70">
										{workspace.plugins.map((plugin) => {
											const status = !plugin.installed
												? "missing"
												: plugin.invalidMessage
													? "invalid"
													: "ok";
											return (
												<li key={plugin.packageName}>
													<Link
														to="/plugins"
														className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/40"
													>
														<div className="flex min-w-0 items-center gap-3">
															<span
																className={`grid size-7 shrink-0 place-items-center rounded-md border ${
																	plugin.isActiveType
																		? "border-brand/25 bg-brand/10 text-brand"
																		: "border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400"
																}`}
															>
																{plugin.isActiveType ? (
																	<Layers
																		className="size-3.5"
																		aria-hidden="true"
																	/>
																) : (
																	<Box
																		className="size-3.5"
																		aria-hidden="true"
																	/>
																)}
															</span>
															<div className="min-w-0">
																<p className="truncate text-sm font-medium text-foreground">
																	{plugin.displayName ?? plugin.packageName}
																</p>
																<p className="truncate font-mono text-[11px] text-muted-foreground">
																	{plugin.packageName}
																</p>
															</div>
														</div>

														<div className="flex shrink-0 items-center gap-2.5">
															<span className="font-mono text-xs text-muted-foreground tabular-nums">
																v
																{plugin.installedVersion ??
																	plugin.declaredVersion}
															</span>
															<Tooltip>
																<TooltipTrigger asChild>
																	<span
																		className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
																			status === "ok"
																				? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
																				: status === "missing"
																					? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
																					: "bg-rose-500/10 text-rose-700 dark:text-rose-400"
																		}`}
																	>
																		{status === "invalid" && (
																			<AlertTriangle
																				className="size-3"
																				aria-hidden="true"
																			/>
																		)}
																		{status === "ok"
																			? "Installed"
																			: status === "missing"
																				? "Missing"
																				: "Invalid"}
																	</span>
																</TooltipTrigger>
																<TooltipContent side="left">
																	{status === "ok"
																		? "Installed locally"
																		: status === "missing"
																			? "Not installed locally"
																			: plugin.invalidMessage}
																</TooltipContent>
															</Tooltip>
														</div>
													</Link>
												</li>
											);
										})}
									</ul>
								)}
							</>
						)}
					</section>
				</div>
			)}
		</div>
	);
}
