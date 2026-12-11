import type { CoreRelationType, ModelRelation } from "@firewake/core";
import { Link } from "@tanstack/react-router";
import {
	AlertTriangle,
	ArrowLeftRight,
	Asterisk,
	GitFork,
	Link2,
	Network,
	Pencil,
	Plus,
	Table2,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TableSearch,
} from "@/components/ui/table";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import type { StudioModelWarning } from "@/models.server";

const RELATION_META: Record<
	CoreRelationType,
	{
		shortLabel: string;
		Icon: typeof Link2;
		badgeClass: string;
	}
> = {
	"one-to-one": {
		shortLabel: "1:1",
		Icon: ArrowLeftRight,
		badgeClass:
			"border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
	},
	"one-to-many": {
		shortLabel: "1:N",
		Icon: GitFork,
		badgeClass:
			"border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
	},
	"many-to-one": {
		shortLabel: "N:1",
		Icon: Link2,
		badgeClass:
			"border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
	},
	"many-to-many": {
		shortLabel: "M:N",
		Icon: Network,
		badgeClass:
			"border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
	},
};

export function ModelRelationsTable({
	relations,
	existingModelNames,
	modelWarnings,
	busy,
	onAdd,
	onEdit,
	onRemove,
}: {
	relations: ReadonlyArray<readonly [string, ModelRelation]>;
	existingModelNames: ReadonlySet<string>;
	modelWarnings: readonly StudioModelWarning[];
	busy: boolean;
	onAdd: () => void;
	onEdit: (name: string, relation: ModelRelation) => void;
	onRemove: (name: string) => void;
}) {
	const [search, setSearch] = useState("");
	const normalized = search.trim().toLowerCase();
	const filtered = normalized
		? relations.filter(
				([name, rel]) =>
					name.toLowerCase().includes(normalized) ||
					rel.target.toLowerCase().includes(normalized),
			)
		: relations;

	const warningFor = (relationName: string, code: string) =>
		modelWarnings.find(
			(warning) =>
				warning.relationName === relationName && warning.code === code,
		);

	return (
		<section className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<h2 className="text-sm font-semibold">Relations</h2>
					<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
						{normalized
							? `${filtered.length} / ${relations.length}`
							: relations.length}
					</span>
				</div>
				{relations.length > 0 && (
					<TableSearch
						value={search}
						onChange={setSearch}
						placeholder="Filter relations…"
						ariaLabel="Filter relations by name"
					/>
				)}
			</div>

			{relations.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed bg-surface/40 px-6 py-10 text-center">
					<p className="text-sm font-medium">No relations defined yet</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={onAdd}
					>
						<Plus aria-hidden="true" />
						Add relation
					</Button>
				</div>
			) : (
				<Table className="min-w-[48rem] table-fixed">
					<colgroup>
						<col className="w-[26%]" />
						<col className="w-[13%]" />
						<col className="w-[22%]" />
						<col />
						<col className="w-24" />
					</colgroup>
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead>Relation</TableHead>
							<TableHead>Cardinality</TableHead>
							<TableHead>Target</TableHead>
							<TableHead>Options</TableHead>
							<TableHead className="text-right">Actions</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{filtered.length === 0 ? (
							<TableRow className="hover:bg-transparent">
								<TableCell
									colSpan={5}
									className="py-8 text-center text-xs text-muted-foreground"
								>
									No relations matching &ldquo;{search.trim()}&rdquo;.
								</TableCell>
							</TableRow>
						) : (
							filtered.map(([relName, rel]) => {
								const meta = RELATION_META[rel.type];
								const RelIcon = meta.Icon;
								const targetExists = existingModelNames.has(rel.target);
								const missingTargetWarn = warningFor(
									relName,
									"UNKNOWN_RELATION_TARGET",
								);
								const missingInverseWarn = warningFor(
									relName,
									"UNKNOWN_RELATION_INVERSE",
								);
								const isFkOwner =
									rel.type === "one-to-one" || rel.type === "many-to-one";
								const hasOptions =
									(isFkOwner && (rel.required || rel.onDelete)) ||
									(rel.type === "many-to-many" && rel.through) ||
									rel.inverse !== undefined;

								return (
									<TableRow key={relName} className="group">
										<TableCell>
											<div className="space-y-0.5">
												<p className="truncate font-mono text-[13px] font-medium text-foreground">
													{relName}
												</p>
												{rel.description && (
													<p className="text-xs text-muted-foreground wrap-anywhere">
														{rel.description}
													</p>
												)}
											</div>
										</TableCell>

										<TableCell className="whitespace-nowrap">
											<Tooltip>
												<TooltipTrigger asChild>
													<span
														className={`inline-flex cursor-default items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${meta.badgeClass}`}
													>
														<RelIcon className="size-3" aria-hidden="true" />
														{meta.shortLabel}
													</span>
												</TooltipTrigger>
												<TooltipContent>{rel.type}</TooltipContent>
											</Tooltip>
										</TableCell>

										<TableCell className="whitespace-nowrap">
											{targetExists ? (
												<Link
													to="/models/$name"
													params={{ name: rel.target }}
													className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-surface px-2 py-0.5 font-mono text-xs font-medium text-foreground transition-colors hover:border-brand/40 hover:text-brand"
												>
													<Table2
														className="size-3 text-muted-foreground"
														aria-hidden="true"
													/>
													<span>{rel.target}</span>
												</Link>
											) : (
												<div className="inline-flex items-center gap-2">
													<Tooltip>
														<TooltipTrigger asChild>
															<span className="inline-flex cursor-default items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-xs font-medium text-amber-800 dark:text-amber-300">
																<AlertTriangle
																	className="size-3"
																	aria-hidden="true"
																/>
																<span>{rel.target}</span>
																<span className="font-sans text-[11px] opacity-80">
																	missing
																</span>
															</span>
														</TooltipTrigger>
														<TooltipContent>
															{missingTargetWarn?.message ??
																`Model "${rel.target}" does not exist yet.`}
														</TooltipContent>
													</Tooltip>
													<Link
														to="/models"
														search={{ new: true, name: rel.target }}
														className="text-xs font-medium text-brand underline-offset-4 hover:underline"
													>
														Create
													</Link>
												</div>
											)}
										</TableCell>

										<TableCell>
											{hasOptions ? (
												<div className="flex flex-wrap items-center gap-1.5">
													{isFkOwner && rel.required && (
														<span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
															<Asterisk className="size-3" aria-hidden="true" />
															required
														</span>
													)}
													{isFkOwner && rel.onDelete && (
														<span className="inline-flex items-center gap-1 rounded-md bg-muted/80 px-2 py-0.5 text-xs text-muted-foreground">
															<span>onDelete</span>
															<code className="font-mono font-medium text-foreground">
																{rel.onDelete}
															</code>
														</span>
													)}
													{rel.type === "many-to-many" && rel.through && (
														<span className="inline-flex items-center gap-1 rounded-md bg-muted/80 px-2 py-0.5 text-xs text-muted-foreground">
															<span>through</span>
															<code className="font-mono font-medium text-foreground">
																{rel.through}
															</code>
														</span>
													)}
													{rel.inverse &&
														(missingInverseWarn ? (
															<Tooltip>
																<TooltipTrigger asChild>
																	<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-300">
																		<AlertTriangle
																			className="size-3"
																			aria-hidden="true"
																		/>
																		<span>inverse</span>
																		<code className="font-mono font-medium">
																			{rel.inverse}
																		</code>
																	</span>
																</TooltipTrigger>
																<TooltipContent>
																	{missingInverseWarn.message}
																</TooltipContent>
															</Tooltip>
														) : (
															<span className="inline-flex items-center gap-1 rounded-md bg-muted/80 px-2 py-0.5 text-xs text-muted-foreground">
																<span>inverse</span>
																<code className="font-mono font-medium text-foreground">
																	{rel.inverse}
																</code>
															</span>
														))}
												</div>
											) : (
												<span className="text-xs text-muted-foreground/60">
													—
												</span>
											)}
										</TableCell>

										<TableCell className="text-right whitespace-nowrap">
											<div className="inline-flex items-center gap-0.5">
												<Tooltip>
													<TooltipTrigger asChild>
														<Button
															type="button"
															variant="ghost"
															size="icon-xs"
															disabled={busy}
															aria-label={`Edit relation ${relName}`}
															onClick={() => onEdit(relName, rel)}
															className="text-muted-foreground hover:text-foreground"
														>
															<Pencil className="size-3.5" aria-hidden="true" />
														</Button>
													</TooltipTrigger>
													<TooltipContent>Edit relation</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger asChild>
														<Button
															type="button"
															variant="ghost"
															size="icon-xs"
															disabled={busy}
															aria-label={`Remove relation ${relName}`}
															onClick={() => onRemove(relName)}
															className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
														>
															<Trash2 className="size-3.5" aria-hidden="true" />
														</Button>
													</TooltipTrigger>
													<TooltipContent>Remove relation</TooltipContent>
												</Tooltip>
											</div>
										</TableCell>
									</TableRow>
								);
							})
						)}
					</TableBody>
				</Table>
			)}
		</section>
	);
}
