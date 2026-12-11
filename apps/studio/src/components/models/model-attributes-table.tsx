import type { CoreAttributeType, ModelAttribute } from "@firewake/core";
import {
	Asterisk,
	Braces,
	Calendar,
	Fingerprint,
	Hash,
	List,
	Pencil,
	Plus,
	ToggleLeft,
	Trash2,
	Type,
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

const TYPE_META: Record<
	CoreAttributeType,
	{
		Icon: typeof Type;
		badgeClass: string;
	}
> = {
	string: {
		Icon: Type,
		badgeClass:
			"border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
	},
	number: {
		Icon: Hash,
		badgeClass:
			"border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
	},
	boolean: {
		Icon: ToggleLeft,
		badgeClass:
			"border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
	},
	date: {
		Icon: Calendar,
		badgeClass:
			"border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
	},
	enum: {
		Icon: List,
		badgeClass:
			"border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
	},
	json: {
		Icon: Braces,
		badgeClass:
			"border-orange-500/25 bg-orange-500/10 text-orange-700 dark:text-orange-300",
	},
};

export function ModelAttributesTable({
	attributes,
	busy,
	onAdd,
	onEdit,
	onRemove,
}: {
	attributes: ReadonlyArray<readonly [string, ModelAttribute]>;
	busy: boolean;
	onAdd: () => void;
	onEdit: (name: string, attribute: ModelAttribute) => void;
	onRemove: (name: string) => void;
}) {
	const [search, setSearch] = useState("");
	const normalized = search.trim().toLowerCase();
	const filtered = normalized
		? attributes.filter(([name]) => name.toLowerCase().includes(normalized))
		: attributes;

	return (
		<section className="space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<h2 className="text-sm font-semibold">Attributes</h2>
					<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
						{normalized
							? `${filtered.length} / ${attributes.length}`
							: attributes.length}
					</span>
				</div>
				{attributes.length > 0 && (
					<TableSearch
						value={search}
						onChange={setSearch}
						placeholder="Filter attributes…"
						ariaLabel="Filter attributes by name"
					/>
				)}
			</div>

			{attributes.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed bg-surface/40 px-6 py-10 text-center">
					<p className="text-sm font-medium">No attributes defined yet</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={onAdd}
					>
						<Plus aria-hidden="true" />
						Add attribute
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
							<TableHead>Attribute</TableHead>
							<TableHead>Type</TableHead>
							<TableHead>Constraints</TableHead>
							<TableHead>Default &amp; values</TableHead>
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
									No attributes matching &ldquo;{search.trim()}&rdquo;.
								</TableCell>
							</TableRow>
						) : (
							filtered.map(([attrName, attr]) => {
								const meta = TYPE_META[attr.type];
								const TypeIcon = meta.Icon;
								const enumOverflow =
									attr.type === "enum" && attr.values.length > 3
										? attr.values.length - 3
										: 0;

								return (
									<TableRow key={attrName} className="group">
										<TableCell>
											<div className="space-y-0.5">
												<p className="truncate font-mono text-[13px] font-medium text-foreground">
													{attrName}
												</p>
												{attr.description && (
													<p className="text-xs text-muted-foreground wrap-anywhere">
														{attr.description}
													</p>
												)}
											</div>
										</TableCell>

										<TableCell className="whitespace-nowrap">
											<span
												className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-medium ${meta.badgeClass}`}
											>
												<TypeIcon className="size-3" aria-hidden="true" />
												{attr.type}
											</span>
										</TableCell>

										<TableCell className="whitespace-nowrap">
											{attr.required || attr.unique ? (
												<div className="flex flex-wrap items-center gap-1.5">
													{attr.required && (
														<Tooltip>
															<TooltipTrigger asChild>
																<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
																	<Asterisk
																		className="size-3"
																		aria-hidden="true"
																	/>
																	required
																</span>
															</TooltipTrigger>
															<TooltipContent>
																Value is required on every record
															</TooltipContent>
														</Tooltip>
													)}
													{attr.unique && (
														<Tooltip>
															<TooltipTrigger asChild>
																<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
																	<Fingerprint
																		className="size-3"
																		aria-hidden="true"
																	/>
																	unique
																</span>
															</TooltipTrigger>
															<TooltipContent>
																Values must be unique across records
															</TooltipContent>
														</Tooltip>
													)}
												</div>
											) : (
												<span className="text-xs text-muted-foreground/60">
													—
												</span>
											)}
										</TableCell>

										<TableCell>
											<div className="flex flex-wrap items-center gap-1.5">
												{attr.type === "enum" && (
													<>
														{attr.values.slice(0, 3).map((value) => (
															<code
																key={value}
																className="rounded border border-border/80 bg-surface px-1.5 py-0.5 font-mono text-[11px] text-foreground/85"
															>
																{value}
															</code>
														))}
														{enumOverflow > 0 && (
															<Tooltip>
																<TooltipTrigger asChild>
																	<span className="cursor-default rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
																		+{enumOverflow}
																	</span>
																</TooltipTrigger>
																<TooltipContent>
																	<p className="font-mono text-[11px]">
																		{attr.values.join(", ")}
																	</p>
																</TooltipContent>
															</Tooltip>
														)}
													</>
												)}
												{attr.type !== "json" && attr.default !== undefined && (
													<Tooltip>
														<TooltipTrigger asChild>
															<span className="inline-flex cursor-default items-center gap-1 rounded-md bg-muted/80 px-2 py-0.5 text-xs text-muted-foreground">
																<span>default</span>
																<code className="font-mono font-medium text-foreground">
																	{String(attr.default)}
																</code>
															</span>
														</TooltipTrigger>
														<TooltipContent>Default value</TooltipContent>
													</Tooltip>
												)}
												{attr.type !== "enum" &&
													(attr.type === "json" ||
														attr.default === undefined) && (
														<span className="text-xs text-muted-foreground/60">
															—
														</span>
													)}
											</div>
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
															aria-label={`Edit ${attrName}`}
															onClick={() => onEdit(attrName, attr)}
															className="text-muted-foreground hover:text-foreground"
														>
															<Pencil className="size-3.5" aria-hidden="true" />
														</Button>
													</TooltipTrigger>
													<TooltipContent>Edit attribute</TooltipContent>
												</Tooltip>

												<Tooltip>
													<TooltipTrigger asChild>
														<Button
															type="button"
															variant="ghost"
															size="icon-xs"
															disabled={busy}
															aria-label={`Remove ${attrName}`}
															onClick={() => onRemove(attrName)}
															className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
														>
															<Trash2 className="size-3.5" aria-hidden="true" />
														</Button>
													</TooltipTrigger>
													<TooltipContent>Remove attribute</TooltipContent>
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
