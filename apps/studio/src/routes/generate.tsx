import type {
	GeneratedFileSummary,
	GenerationIssue,
	PlannedTemplateSummary,
} from "@firewake/core";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	AlertTriangle,
	Blocks,
	CheckCircle2,
	CircleAlert,
	FileCode2,
	Loader2,
	Play,
	RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
	buildFileTree,
	collectDirectoryPaths,
} from "@/components/generate/file-tree";
import { GenerationOutputPanel } from "@/components/generate/output-panel";
import { TemplateList } from "@/components/generate/template-list";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { WorkspaceIssues } from "@/components/workspace-issues";
import {
	generateWorkspaceFiles,
	getGenerationPlan,
} from "@/workspace.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/generate")({
	head: () => ({ meta: [{ title: "Generate | Firewake Studio" }] }),
	loader: () => getGenerationPlan(),
	component: GeneratePage,
});

interface CompletedRun {
	files: GeneratedFileSummary[];
	completedAt: string;
}

function GeneratePage() {
	const workspace = RootRoute.useLoaderData();
	const plan = Route.useLoaderData();

	if (!workspace.success) {
		return (
			<div className="space-y-6">
				<header className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Code generation
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Generate
					</h1>
				</header>
				<WorkspaceIssues issues={workspace.issues} />
			</div>
		);
	}

	return <GenerateWorkspaceView plan={plan} />;
}

function GenerateWorkspaceView({
	plan,
}: {
	plan: Awaited<ReturnType<typeof getGenerationPlan>>;
}) {
	const router = useRouter();
	const toast = useToast();
	const runGenerate = useServerFn(generateWorkspaceFiles);

	const templates: readonly PlannedTemplateSummary[] = plan.success
		? plan.templates
		: [];
	const allPlannedFiles: readonly GeneratedFileSummary[] = plan.success
		? plan.files
		: [];

	const [deselectedKeys, setDeselectedKeys] = useState<Set<string>>(
		() => new Set(),
	);
	const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(
		() => new Set(),
	);
	const [isGenerating, setIsGenerating] = useState(false);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const [runIssues, setRunIssues] = useState<GenerationIssue[] | null>(null);
	const [lastRun, setLastRun] = useState<CompletedRun | null>(null);
	const [viewMode, setViewMode] = useState<"plan" | "result">("plan");
	const [selectedFilePath, setSelectedFilePath] = useState<string>();

	const selectedTemplateKeys = useMemo(
		() =>
			templates
				.filter((template) => !deselectedKeys.has(template.key))
				.map((template) => template.key),
		[templates, deselectedKeys],
	);

	const filteredPlannedFiles = useMemo(
		() =>
			allPlannedFiles.filter((file) => !deselectedKeys.has(file.templateKey)),
		[allPlannedFiles, deselectedKeys],
	);

	const activeMode: "plan" | "result" =
		viewMode === "result" && lastRun !== null ? "result" : "plan";

	const activeFiles =
		activeMode === "result" && lastRun ? lastRun.files : filteredPlannedFiles;

	const treeNodes = useMemo(() => buildFileTree(activeFiles), [activeFiles]);
	const allDirectoryPaths = useMemo(
		() => collectDirectoryPaths(treeNodes),
		[treeNodes],
	);

	const inspectedFile = useMemo(
		() =>
			activeFiles.find((file) => file.relativePath === selectedFilePath) ??
			activeFiles[0],
		[activeFiles, selectedFilePath],
	);

	function toggleTemplate(key: string) {
		setDeselectedKeys((previous) => {
			const next = new Set(previous);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
		setViewMode("plan");
	}

	function selectAllTemplates() {
		setDeselectedKeys(new Set());
		setViewMode("plan");
	}

	function clearTemplates() {
		setDeselectedKeys(new Set(templates.map((template) => template.key)));
		setViewMode("plan");
	}

	function toggleDirectory(path: string) {
		setCollapsedDirs((previous) => {
			const next = new Set(previous);
			if (next.has(path)) next.delete(path);
			else next.add(path);
			return next;
		});
	}

	async function handleRefresh() {
		setIsRefreshing(true);
		try {
			await router.invalidate();
		} finally {
			setIsRefreshing(false);
		}
	}

	async function handleGenerate() {
		setIsGenerating(true);
		setRunIssues(null);
		try {
			const result = await runGenerate({
				data: { selectedTemplates: selectedTemplateKeys },
			});
			if (!result.success) {
				setRunIssues(result.issues);
				toast.error(result.issues[0]?.message ?? "Code generation failed.");
				return;
			}

			const inserted = result.files.filter(
				(file) => !file.existedBefore,
			).length;
			const updated = result.files.filter((file) => file.existedBefore).length;

			setLastRun({
				files: result.files,
				completedAt: new Date().toLocaleTimeString(),
			});
			setViewMode("result");
			if (result.files[0]) {
				setSelectedFilePath(result.files[0].relativePath);
			}

			toast.success(
				result.files.length === 0
					? "Generation finished with no files to write."
					: `Generated ${result.files.length} ${result.files.length === 1 ? "file" : "files"} (${inserted} inserted, ${updated} updated).`,
			);

			await router.invalidate();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Code generation failed.",
			);
		} finally {
			setIsGenerating(false);
		}
	}

	const canGenerate =
		plan.success &&
		selectedTemplateKeys.length > 0 &&
		!isGenerating &&
		!isRefreshing;

	return (
		<div className="space-y-6">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div className="min-w-0 space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Code generation
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Generate
					</h1>
					<p className="text-sm text-muted-foreground">
						Inspect plugin templates, review target paths, and generate files
						into your workspace.
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={isRefreshing || isGenerating}
						onClick={handleRefresh}
					>
						<RefreshCw
							className={isRefreshing ? "animate-spin" : ""}
							aria-hidden="true"
						/>
						Refresh
					</Button>
					<Button
						type="button"
						size="sm"
						disabled={!canGenerate}
						onClick={handleGenerate}
					>
						{isGenerating ? (
							<Loader2 className="animate-spin" aria-hidden="true" />
						) : (
							<Play aria-hidden="true" />
						)}
						{isGenerating
							? "Generating..."
							: filteredPlannedFiles.length > 0
								? `Generate ${filteredPlannedFiles.length} ${filteredPlannedFiles.length === 1 ? "file" : "files"}`
								: "Generate"}
					</Button>
				</div>
			</header>

			{!plan.success && (
				<Alert variant="destructive">
					<CircleAlert aria-hidden="true" />
					<AlertTitle>Generation plan could not be built</AlertTitle>
					<AlertDescription className="space-y-3">
						<ul className="space-y-1.5">
							{plan.issues.map((issue) => (
								<li
									key={`${issue.code}:${issue.filePath ?? ""}:${issue.message}`}
									className="flex items-start gap-2 text-xs"
								>
									<span className="shrink-0 font-mono font-semibold">
										{issue.code}
									</span>
									<span className="wrap-anywhere">{issue.message}</span>
								</li>
							))}
						</ul>
						<div className="flex flex-wrap gap-2 pt-1">
							<Button asChild variant="outline" size="xs">
								<Link to="/plugins">Open Plugins</Link>
							</Button>
							<Button asChild variant="outline" size="xs">
								<Link to="/models" search={{}}>
									Open Models
								</Link>
							</Button>
						</div>
					</AlertDescription>
				</Alert>
			)}

			{runIssues && runIssues.length > 0 && (
				<Alert variant="destructive">
					<CircleAlert aria-hidden="true" />
					<AlertTitle>Code generation failed</AlertTitle>
					<AlertDescription>
						<ul className="space-y-1.5">
							{runIssues.map((issue) => (
								<li
									key={`${issue.code}:${issue.filePath ?? ""}:${issue.message}`}
									className="flex items-start gap-2 text-xs"
								>
									<span className="shrink-0 font-mono font-semibold">
										{issue.code}
									</span>
									<span className="wrap-anywhere">{issue.message}</span>
								</li>
							))}
						</ul>
					</AlertDescription>
				</Alert>
			)}

			{plan.success && plan.warnings.length > 0 && (
				<Alert>
					<AlertTriangle className="text-amber-600 dark:text-amber-400" />
					<AlertTitle>
						{plan.warnings.length}{" "}
						{plan.warnings.length === 1 ? "warning" : "warnings"}
					</AlertTitle>
					<AlertDescription className="space-y-2 text-xs">
						<p>
							Generation can still run. Review the messages below before
							continuing.
						</p>
						<ul className="space-y-1">
							{plan.warnings.map((warning) => (
								<li key={`${warning.code}:${warning.message}`}>
									<span className="font-mono font-semibold">
										{warning.code}
									</span>
									<span className="wrap-anywhere"> — {warning.message}</span>
								</li>
							))}
						</ul>
						{plan.warnings.some((warning) =>
							warning.code.startsWith("UNKNOWN_RELATION"),
						) && (
							<p>
								<Link
									to="/models"
									search={{}}
									className="font-medium underline underline-offset-4"
								>
									Review models
								</Link>
							</p>
						)}
					</AlertDescription>
				</Alert>
			)}

			{plan.success && lastRun && (
				<section
					aria-live="polite"
					className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-4 py-3 text-sm"
				>
					<div className="flex flex-wrap items-center gap-2.5">
						<CheckCircle2
							className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
							aria-hidden="true"
						/>
						<span className="font-medium text-foreground">
							Last run ({lastRun.completedAt}): {lastRun.files.length}{" "}
							{lastRun.files.length === 1 ? "file" : "files"} written
						</span>
						<span className="inline-flex items-center gap-1.5 text-xs">
							<span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
								{lastRun.files.filter((file) => !file.existedBefore).length}{" "}
								inserted
							</span>
							<span className="rounded-md border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-700 tabular-nums dark:text-sky-400">
								{lastRun.files.filter((file) => file.existedBefore).length}{" "}
								updated
							</span>
						</span>
					</div>
					<div className="flex items-center gap-1.5">
						<Button
							type="button"
							variant={activeMode === "result" ? "secondary" : "ghost"}
							size="xs"
							onClick={() => setViewMode("result")}
						>
							Show run result
						</Button>
						<Button
							type="button"
							variant={activeMode === "plan" ? "secondary" : "ghost"}
							size="xs"
							onClick={() => setViewMode("plan")}
						>
							Show live plan
						</Button>
					</div>
				</section>
			)}

			{plan.success && templates.length === 0 ? (
				<section className="flex flex-col items-center justify-center gap-3 rounded-xl border bg-card px-6 py-14 text-center">
					<div className="grid size-10 place-items-center rounded-lg border bg-surface text-muted-foreground">
						<FileCode2 className="size-5" aria-hidden="true" />
					</div>
					<div className="space-y-1">
						<h2 className="text-base font-semibold">
							No templates available yet
						</h2>
						<p className="max-w-md text-sm text-muted-foreground">
							None of the currently installed plugins declare templates in{" "}
							<code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
								package.json#firewake.templates
							</code>
							.
						</p>
					</div>
					<Button asChild variant="outline" size="sm">
						<Link to="/plugins">
							<Blocks aria-hidden="true" />
							Manage plugins
						</Link>
					</Button>
				</section>
			) : plan.success ? (
				<>
					<TemplateList
						templates={templates}
						plannedFiles={allPlannedFiles}
						modelCount={plan.modelCount}
						deselectedKeys={deselectedKeys}
						onToggleTemplate={toggleTemplate}
						onSelectAll={selectAllTemplates}
						onClearAll={clearTemplates}
					/>

					<GenerationOutputPanel
						mode={activeMode}
						files={activeFiles}
						treeNodes={treeNodes}
						hasDirectories={allDirectoryPaths.length > 0}
						collapsedDirs={collapsedDirs}
						inspectedFile={inspectedFile}
						hasSelection={selectedTemplateKeys.length > 0}
						modelCount={plan.modelCount}
						onToggleDir={toggleDirectory}
						onExpandAll={() => setCollapsedDirs(new Set())}
						onCollapseAll={() => setCollapsedDirs(new Set(allDirectoryPaths))}
						onSelectFile={(file) => setSelectedFilePath(file.relativePath)}
					/>
				</>
			) : null}
		</div>
	);
}
