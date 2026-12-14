import { Link, useRouterState } from "@tanstack/react-router";
import {
	Blocks,
	ChevronRight,
	Database,
	FileCode2,
	Flame,
	LayoutDashboard,
	Menu,
	Network,
	Plus,
	SlidersHorizontal,
	Table2,
	X,
} from "lucide-react";
import { Collapsible } from "radix-ui";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import type { loadStudioWorkspace } from "@/workspace.server";

export type StudioWorkspaceData = Awaited<
	ReturnType<typeof loadStudioWorkspace>
>;

export function StudioSidebar({
	workspace,
}: {
	workspace: StudioWorkspaceData;
}) {
	const [modelsOpen, setModelsOpen] = useState(true);
	const [mobileOpen, setMobileOpen] = useState(false);

	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});

	const activeTypePlugin = workspace.success
		? workspace.plugins.find((plugin) => plugin.isActiveType)
		: undefined;

	const projectName = workspace.success
		? workspace.config.name
		: "Firewake Studio";
	const projectSubtitle = workspace.success
		? (activeTypePlugin?.displayName ??
			workspace.config.type ??
			"Local workspace")
		: "Configuration error";

	const hasAnyError =
		!workspace.success ||
		workspace.pluginIssues.length > 0 ||
		workspace.hasModelIssues;
	const hasWarning =
		!hasAnyError &&
		workspace.success &&
		(workspace.needsInstall || workspace.hasModelWarnings);

	const healthTooltip = !workspace.success
		? "Workspace configuration has validation issues"
		: workspace.pluginIssues.length > 0
			? "Plugin configuration could not be read"
			: workspace.hasModelIssues
				? "One or more model files failed validation"
				: workspace.needsInstall
					? "Some declared plugins need to be installed"
					: workspace.hasModelWarnings
						? "One or more relations reference missing targets"
						: "Workspace is valid";

	const healthDotClass = hasAnyError
		? "bg-rose-500 ring-rose-500/20"
		: hasWarning
			? "bg-amber-500 ring-amber-500/20"
			: "bg-emerald-500 ring-emerald-500/20";

	const models = workspace.success ? workspace.models : [];
	const onModelsIndex = pathname === "/models" || pathname === "/models/";
	const onModelsBranch =
		pathname === "/models" || pathname.startsWith("/models/");

	const navContent = (
		<>
			<nav
				aria-label="Workspace"
				className="flex-1 space-y-5 overflow-y-auto px-3 py-3"
			>
				<div className="space-y-0.5">
					<p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase">
						Workspace
					</p>
					<Link
						to="/"
						activeOptions={{ exact: true }}
						onClick={() => setMobileOpen(false)}
						className="group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
					>
						<LayoutDashboard
							className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
							aria-hidden="true"
						/>
						<span>Dashboard</span>
					</Link>
					<Link
						to="/project"
						activeOptions={{ exact: true }}
						onClick={() => setMobileOpen(false)}
						className="group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
					>
						<SlidersHorizontal
							className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
							aria-hidden="true"
						/>
						<span>Project</span>
					</Link>
				</div>

				<div className="space-y-0.5">
					<div className="flex items-center justify-between px-2.5 pb-1">
						<p className="text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase">
							Data
						</p>
						{workspace.success && !workspace.hasModelIssues && (
							<Tooltip>
								<TooltipTrigger asChild>
									<Link
										to="/models"
										search={{ new: true }}
										onClick={() => setMobileOpen(false)}
										aria-label="New entity"
										className="inline-flex size-5 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
									>
										<Plus className="size-3.5" aria-hidden="true" />
									</Link>
								</TooltipTrigger>
								<TooltipContent side="right">New entity</TooltipContent>
							</Tooltip>
						)}
					</div>

					<Collapsible.Root open={modelsOpen} onOpenChange={setModelsOpen}>
						<div className="flex items-center gap-0.5">
							<Link
								to="/models"
								search={{}}
								onClick={() => setMobileOpen(false)}
								aria-current={onModelsIndex ? "page" : undefined}
								className={`group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
									onModelsIndex
										? "bg-sidebar-accent text-sidebar-accent-foreground"
										: onModelsBranch
											? "text-sidebar-accent-foreground hover:bg-sidebar-accent/70"
											: "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
								}`}
							>
								<span className="flex min-w-0 items-center gap-2.5">
									<Database
										className={`size-4 shrink-0 transition-colors ${
											onModelsBranch
												? "text-brand"
												: "text-muted-foreground group-hover:text-sidebar-accent-foreground"
										}`}
										aria-hidden="true"
									/>
									<span className="truncate">Models</span>
								</span>
								<span className="flex items-center gap-1.5">
									{workspace.success && workspace.hasModelIssues ? (
										<Tooltip>
											<TooltipTrigger asChild>
												<span className="inline-flex size-2 rounded-full bg-rose-500 ring-2 ring-rose-500/20">
													<span className="sr-only">
														Model validation failed
													</span>
												</span>
											</TooltipTrigger>
											<TooltipContent side="right">
												Model validation failed
											</TooltipContent>
										</Tooltip>
									) : workspace.success ? (
										<>
											{workspace.hasModelWarnings && (
												<Tooltip>
													<TooltipTrigger asChild>
														<span className="inline-flex size-2 rounded-full bg-amber-500 ring-2 ring-amber-500/20">
															<span className="sr-only">
																Relations have missing targets
															</span>
														</span>
													</TooltipTrigger>
													<TooltipContent side="right">
														Relations have missing targets
													</TooltipContent>
												</Tooltip>
											)}
											<span className="text-xs text-muted-foreground tabular-nums">
												{models.length}
											</span>
										</>
									) : null}
								</span>
							</Link>
							{models.length > 0 && (
								<Collapsible.Trigger
									type="button"
									aria-label={
										modelsOpen ? "Collapse entities" : "Expand entities"
									}
									className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
								>
									<ChevronRight
										className={`size-3.5 transition-transform duration-150 ${
											modelsOpen ? "rotate-90" : ""
										}`}
										aria-hidden="true"
									/>
								</Collapsible.Trigger>
							)}
						</div>

						{models.length > 0 && (
							<Collapsible.Content className="mt-1 ml-4 space-y-0.5 border-l border-sidebar-border/80 pl-2.5">
								{models.map((model) => (
									<Link
										key={model.name}
										to="/models/$name"
										params={{ name: model.name }}
										activeOptions={{ exact: true }}
										onClick={() => setMobileOpen(false)}
										className="group flex items-center justify-between gap-2 rounded-md px-2 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground"
									>
										<span className="flex min-w-0 items-center gap-2">
											<Table2
												className="size-3.5 shrink-0 text-muted-foreground/70 group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
												aria-hidden="true"
											/>
											<span className="truncate font-mono text-xs">
												{model.name}
											</span>
										</span>
										<span className="flex items-center gap-1.5">
											{model.warningCount > 0 && (
												<span className="inline-flex size-1.5 rounded-full bg-amber-500">
													<span className="sr-only">
														{model.warningCount} relation warnings
													</span>
												</span>
											)}
											<span className="text-[11px] text-muted-foreground/80 tabular-nums">
												{model.attributeCount}
											</span>
										</span>
									</Link>
								))}
							</Collapsible.Content>
						)}
					</Collapsible.Root>

					<Link
						to="/diagram"
						activeOptions={{ exact: true }}
						onClick={() => setMobileOpen(false)}
						className="group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
					>
						<Network
							className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
							aria-hidden="true"
						/>
						<span>Diagram</span>
					</Link>
				</div>

				<div className="space-y-0.5">
					<p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase">
						Generation
					</p>
					<Link
						to="/generate"
						activeOptions={{ exact: true }}
						onClick={() => setMobileOpen(false)}
						className="group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
					>
						<FileCode2
							className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
							aria-hidden="true"
						/>
						<span>Generate</span>
					</Link>
				</div>

				<div className="space-y-0.5">
					<p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/80 uppercase">
						Extensions
					</p>
					<Link
						to="/plugins"
						activeOptions={{ exact: true }}
						onClick={() => setMobileOpen(false)}
						className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
					>
						<span className="flex items-center gap-2.5">
							<Blocks
								className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground group-aria-[current=page]:text-brand"
								aria-hidden="true"
							/>
							<span>Plugins</span>
						</span>
						{workspace.success && (
							<span className="flex items-center gap-1.5">
								{workspace.pluginIssues.length > 0 ? (
									<Tooltip>
										<TooltipTrigger asChild>
											<span className="inline-flex size-2 rounded-full bg-rose-500 ring-2 ring-rose-500/20">
												<span className="sr-only">
													Plugin configuration error
												</span>
											</span>
										</TooltipTrigger>
										<TooltipContent side="right">
											Plugin configuration error
										</TooltipContent>
									</Tooltip>
								) : workspace.needsInstall ? (
									<Tooltip>
										<TooltipTrigger asChild>
											<span className="inline-flex size-2 rounded-full bg-amber-500 ring-2 ring-amber-500/20">
												<span className="sr-only">
													Plugins require installation
												</span>
											</span>
										</TooltipTrigger>
										<TooltipContent side="right">
											Plugins need to be installed locally
										</TooltipContent>
									</Tooltip>
								) : null}
								<span className="text-xs text-muted-foreground tabular-nums">
									{workspace.plugins.length}
								</span>
							</span>
						)}
					</Link>
				</div>
			</nav>

			<div className="flex items-center justify-between gap-2 border-t border-sidebar-border px-3.5 py-2.5">
				{workspace.success ? (
					<Tooltip>
						<TooltipTrigger asChild>
							<span className="inline-flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
								<span>Schema v{workspace.config.schemaVersion}</span>
							</span>
						</TooltipTrigger>
						<TooltipContent side="top" align="start">
							<p className="font-mono text-[11px]">firewake/firewake.yaml</p>
						</TooltipContent>
					</Tooltip>
				) : (
					<span className="text-[11px] text-muted-foreground">
						Firewake Studio
					</span>
				)}
				<ThemeToggle />
			</div>
		</>
	);

	return (
		<aside className="border-b border-sidebar-border bg-sidebar md:sticky md:top-0 md:flex md:h-svh md:flex-col md:border-r md:border-b-0">
			<div className="flex items-center justify-between gap-2 border-b border-sidebar-border/70 px-3.5 py-3">
				<Link
					to="/"
					onClick={() => setMobileOpen(false)}
					className="group flex min-w-0 items-center gap-2.5 rounded-lg py-0.5 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
				>
					<span className="grid size-8 shrink-0 place-items-center rounded-lg border border-brand/25 bg-brand/12 text-brand transition-colors group-hover:bg-brand/18">
						<Flame className="size-4" aria-hidden="true" />
					</span>
					<span className="min-w-0">
						<span className="flex items-center gap-1.5">
							<span className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
								{projectName}
							</span>
							<Tooltip>
								<TooltipTrigger asChild>
									<span
										className={`inline-block size-2 shrink-0 rounded-full ring-2 ${healthDotClass}`}
									>
										<span className="sr-only">{healthTooltip}</span>
									</span>
								</TooltipTrigger>
								<TooltipContent side="right">{healthTooltip}</TooltipContent>
							</Tooltip>
						</span>
						<span className="block truncate text-[11px] text-muted-foreground">
							{projectSubtitle}
						</span>
					</span>
				</Link>

				<button
					type="button"
					onClick={() => setMobileOpen((open) => !open)}
					aria-expanded={mobileOpen}
					aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
					className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:hidden"
				>
					{mobileOpen ? (
						<X className="size-4" aria-hidden="true" />
					) : (
						<Menu className="size-4" aria-hidden="true" />
					)}
				</button>
			</div>

			<div className="hidden min-h-0 flex-1 flex-col md:flex">{navContent}</div>

			{mobileOpen && (
				<div className="flex flex-col border-t border-sidebar-border/60 md:hidden">
					{navContent}
				</div>
			)}
		</aside>
	);
}
