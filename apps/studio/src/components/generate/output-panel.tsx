import type { GeneratedFileSummary } from "@firewake/core";
import { Link } from "@tanstack/react-router";
import { ChevronsDownUp, ChevronsUpDown, FolderTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	FileStatusBadge,
	type FileTreeNode,
	GenerationFileTree,
} from "./file-tree";

export function GenerationOutputPanel({
	mode,
	files,
	treeNodes,
	hasDirectories,
	collapsedDirs,
	inspectedFile,
	hasSelection,
	modelCount,
	onToggleDir,
	onExpandAll,
	onCollapseAll,
	onSelectFile,
}: {
	mode: "plan" | "result";
	files: readonly GeneratedFileSummary[];
	treeNodes: readonly FileTreeNode[];
	hasDirectories: boolean;
	collapsedDirs: ReadonlySet<string>;
	inspectedFile?: GeneratedFileSummary | undefined;
	hasSelection: boolean;
	modelCount: number;
	onToggleDir: (path: string) => void;
	onExpandAll: () => void;
	onCollapseAll: () => void;
	onSelectFile: (file: GeneratedFileSummary) => void;
}) {
	const insertCount = files.filter((file) => !file.existedBefore).length;
	const updateCount = files.filter((file) => file.existedBefore).length;

	return (
		<section className="overflow-hidden rounded-xl border bg-card">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface/60 px-4 py-3">
				<div className="flex flex-wrap items-center gap-2">
					<FolderTree
						className="size-4 text-muted-foreground"
						aria-hidden="true"
					/>
					<h2 className="text-sm font-semibold">
						{mode === "result" ? "Generated files" : "Planned output"}
					</h2>
					<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
						{files.length} {files.length === 1 ? "file" : "files"}
					</span>
					{insertCount > 0 && (
						<span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
							{insertCount} {mode === "result" ? "inserted" : "to insert"}
						</span>
					)}
					{updateCount > 0 && (
						<span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 tabular-nums dark:text-sky-400">
							{updateCount} {mode === "result" ? "updated" : "to update"}
						</span>
					)}
				</div>

				{hasDirectories && (
					<div className="flex items-center gap-1.5">
						<Button
							type="button"
							variant="ghost"
							size="xs"
							onClick={onExpandAll}
						>
							<ChevronsUpDown aria-hidden="true" />
							Expand all
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="xs"
							onClick={onCollapseAll}
						>
							<ChevronsDownUp aria-hidden="true" />
							Collapse all
						</Button>
					</div>
				)}
			</div>

			{files.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
					<p className="text-sm font-medium text-foreground">
						{!hasSelection
							? "No templates selected"
							: "No output files for the current selection"}
					</p>
					<p className="text-xs text-muted-foreground">
						{!hasSelection
							? "Select at least one template above to preview and generate files."
							: "Entity-scoped templates require at least one model under firewake/models/."}
					</p>
					{hasSelection && modelCount === 0 && (
						<Button asChild variant="outline" size="xs" className="mt-1">
							<Link to="/models" search={{ new: true }}>
								Create entity model
							</Link>
						</Button>
					)}
				</div>
			) : (
				<div className="grid divide-y divide-border lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
					<div className="max-h-[34rem] overflow-y-auto p-3">
						<GenerationFileTree
							nodes={treeNodes}
							mode={mode}
							collapsedDirs={collapsedDirs}
							selectedPath={inspectedFile?.relativePath}
							onToggleDir={onToggleDir}
							onSelectFile={onSelectFile}
						/>
					</div>

					{inspectedFile && (
						<div className="flex min-w-0 flex-col">
							<div className="space-y-3 border-b bg-surface/40 px-4 py-3.5">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<p className="truncate font-mono text-sm font-semibold text-foreground">
										{inspectedFile.relativePath}
									</p>
									<FileStatusBadge
										existedBefore={inspectedFile.existedBefore}
										mode={mode}
									/>
								</div>

								<dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
									<div>
										<dt className="text-[11px] font-medium text-muted-foreground">
											Plugin
										</dt>
										<dd className="mt-0.5 font-medium text-foreground">
											{inspectedFile.pluginDisplayName}{" "}
											<span className="font-mono text-[11px] font-normal text-muted-foreground">
												({inspectedFile.pluginPackage})
											</span>
										</dd>
									</div>
									<div>
										<dt className="text-[11px] font-medium text-muted-foreground">
											Template & source
										</dt>
										<dd className="mt-0.5 font-mono text-[11px] text-foreground">
											{inspectedFile.templateId}{" "}
											<span className="text-muted-foreground">
												· {inspectedFile.templateSource}
											</span>
										</dd>
									</div>
									<div>
										<dt className="text-[11px] font-medium text-muted-foreground">
											Scope & input
										</dt>
										<dd className="mt-0.5 text-foreground">
											{inspectedFile.scope === "entity" ? (
												<>
													Per entity{" "}
													{inspectedFile.entityName && (
														<Link
															to="/models/$name"
															params={{ name: inspectedFile.entityName }}
															className="font-mono text-[11px] font-medium text-brand underline underline-offset-4 hover:opacity-80"
														>
															{inspectedFile.entityName}
														</Link>
													)}
												</>
											) : (
												"Once per workspace"
											)}
										</dd>
									</div>
									<div>
										<dt className="text-[11px] font-medium text-muted-foreground">
											Output pattern
										</dt>
										<dd className="mt-0.5 truncate font-mono text-[11px] text-foreground">
											{inspectedFile.outputPattern}
										</dd>
									</div>
								</dl>
							</div>

							<div className="max-h-[24rem] flex-1 overflow-auto bg-muted/25 p-4">
								{inspectedFile.kind === "asset" ? (
									<div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
										{inspectedFile.previewDataUrl ? (
											<div className="grid max-w-xs place-items-center rounded-xl border bg-background p-4 shadow-xs">
												<img
													src={inspectedFile.previewDataUrl}
													alt={inspectedFile.relativePath}
													className="max-h-40 max-w-full object-contain"
												/>
											</div>
										) : null}
										<p className="text-xs text-muted-foreground">
											Binary asset copied from{" "}
											<code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
												{inspectedFile.templateSource}
											</code>
											{inspectedFile.byteLength !== undefined
												? ` (${inspectedFile.byteLength.toLocaleString()} bytes)`
												: ""}
										</p>
									</div>
								) : (
									<pre className="font-mono text-xs leading-relaxed text-foreground">
										<code>{inspectedFile.content}</code>
									</pre>
								)}
							</div>
						</div>
					)}
				</div>
			)}

			{mode === "plan" && files.length > 0 && (
				<div className="flex flex-wrap items-center justify-between gap-2 border-t bg-surface/40 px-4 py-2 text-[11px] text-muted-foreground">
					<span>
						Live preview: {insertCount} new{" "}
						{insertCount === 1 ? "file" : "files"} to insert, {updateCount}{" "}
						existing {updateCount === 1 ? "file" : "files"} to update.
					</span>
					<span>Same Core engine as `firewake generate`</span>
				</div>
			)}
		</section>
	);
}
