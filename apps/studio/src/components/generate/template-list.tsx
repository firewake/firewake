import type {
	GeneratedFileSummary,
	PlannedTemplateSummary,
} from "@firewake/core";
import {
	ArrowRight,
	Box,
	Check,
	FileCode2,
	Image as ImageIcon,
	Layers,
	Table2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function TemplateList({
	templates,
	plannedFiles,
	modelCount,
	deselectedKeys,
	onToggleTemplate,
	onSelectAll,
	onClearAll,
}: {
	templates: readonly PlannedTemplateSummary[];
	plannedFiles: readonly GeneratedFileSummary[];
	modelCount: number;
	deselectedKeys: ReadonlySet<string>;
	onToggleTemplate: (key: string) => void;
	onSelectAll: () => void;
	onClearAll: () => void;
}) {
	const selectedCount = templates.filter(
		(template) => !deselectedKeys.has(template.key),
	).length;

	return (
		<section className="overflow-hidden rounded-xl border bg-card">
			<div className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface/60 px-4 py-3">
				<div className="flex items-center gap-2">
					<FileCode2
						className="size-4 text-muted-foreground"
						aria-hidden="true"
					/>
					<h2 className="text-sm font-semibold">Templates</h2>
					<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
						{selectedCount} / {templates.length} selected
					</span>
				</div>
				<div className="flex items-center gap-1.5">
					<Button
						type="button"
						variant="ghost"
						size="xs"
						disabled={selectedCount === templates.length}
						onClick={onSelectAll}
					>
						Select all
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="xs"
						disabled={selectedCount === 0}
						onClick={onClearAll}
					>
						Clear
					</Button>
				</div>
			</div>

			<ul className="divide-y divide-border/70">
				{templates.map((template) => {
					const isSelected = !deselectedKeys.has(template.key);
					const templateFiles = plannedFiles.filter(
						(file) => file.templateKey === template.key,
					);
					const insertCount = templateFiles.filter(
						(file) => !file.existedBefore,
					).length;
					const updateCount = templateFiles.filter(
						(file) => file.existedBefore,
					).length;

					return (
						<li
							key={template.key}
							className={`transition-colors ${
								isSelected ? "bg-card" : "bg-muted/20 opacity-75"
							}`}
						>
							<label className="flex cursor-pointer items-start gap-3.5 px-4 py-3.5 hover:bg-muted/30">
								<span className="pt-0.5">
									<input
										type="checkbox"
										checked={isSelected}
										onChange={() => onToggleTemplate(template.key)}
										className="sr-only"
									/>
									<span
										aria-hidden="true"
										className={`grid size-4 place-items-center rounded border transition-colors ${
											isSelected
												? "border-brand bg-brand text-brand-foreground"
												: "border-input bg-background"
										}`}
									>
										{isSelected && <Check className="size-3" />}
									</span>
								</span>

								<div className="min-w-0 flex-1 space-y-2">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-mono text-sm font-semibold text-foreground">
												{template.templateId}
											</span>
											<span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
												{template.pluginKind === "project-type" ? (
													<Layers
														className="size-3 text-brand"
														aria-hidden="true"
													/>
												) : (
													<Box
														className="size-3 text-sky-600 dark:text-sky-400"
														aria-hidden="true"
													/>
												)}
												{template.pluginDisplayName}
											</span>
											<span
												className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
													template.kind === "asset"
														? "bg-brand/12 text-brand"
														: template.scope === "entity"
															? "bg-violet-500/10 text-violet-700 dark:text-violet-300"
															: "bg-amber-500/10 text-amber-800 dark:text-amber-300"
												}`}
											>
												{template.kind === "asset" ? (
													<>
														<ImageIcon className="size-3" aria-hidden="true" />
														Binary asset
													</>
												) : template.scope === "entity" ? (
													<>
														<Table2 className="size-3" aria-hidden="true" />
														1× per entity ({modelCount}{" "}
														{modelCount === 1 ? "model" : "models"})
													</>
												) : (
													<>
														<Layers className="size-3" aria-hidden="true" />
														1× per workspace
													</>
												)}
											</span>
										</div>

										<div className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums">
											{insertCount > 0 && (
												<span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
													{insertCount} insert
												</span>
											)}
											{updateCount > 0 && (
												<span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-medium text-sky-700 dark:text-sky-400">
													{updateCount} update
												</span>
											)}
											{template.fileCount === 0 && (
												<span className="rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">
													0 files
												</span>
											)}
										</div>
									</div>

									{template.description && (
										<p className="text-xs text-muted-foreground">
											{template.description}
										</p>
									)}

									<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
										<span className="rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/90">
											{template.source}
										</span>
										<ArrowRight
											className="size-3 shrink-0 text-muted-foreground/70"
											aria-hidden="true"
										/>
										<span className="rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground/90">
											{template.output}
										</span>
									</div>
								</div>
							</label>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
