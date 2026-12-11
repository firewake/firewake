import type { CoreAttributeType } from "@firewake/core";
import { Link } from "@tanstack/react-router";
import { Handle, type NodeProps, Position } from "@xyflow/react";
import {
	AlertTriangle,
	ArrowUpRight,
	Asterisk,
	Fingerprint,
	Plus,
	Table2,
} from "lucide-react";
import { memo } from "react";
import {
	type EntityNodeData,
	MAX_VISIBLE_ATTRIBUTES,
	type MissingEntityNodeData,
} from "./build-schema-graph";
import { useDiagramContext } from "./diagram-context";

const TYPE_SHORT: Record<
	CoreAttributeType,
	{ label: string; dotClass: string }
> = {
	string: { label: "str", dotClass: "bg-sky-500" },
	number: { label: "num", dotClass: "bg-violet-500" },
	boolean: { label: "bool", dotClass: "bg-emerald-500" },
	date: { label: "date", dotClass: "bg-amber-500" },
	enum: { label: "enum", dotClass: "bg-indigo-500" },
	json: { label: "json", dotClass: "bg-orange-500" },
};

const handleClass =
	"!size-2.5 !rounded-full !border-2 !border-card !bg-muted-foreground/45 opacity-0 transition-opacity group-hover/node:opacity-100 hover:!bg-brand";

export const EntityNode = memo(function EntityNode({
	id,
	data,
}: NodeProps & { data: EntityNodeData }) {
	const { model, showAttributes, warningCount } = data;
	const { selectedNodeId, connectedIds } = useDiagramContext();
	const isSelected = selectedNodeId === id;
	const isDimmed = connectedIds !== undefined && !connectedIds.has(id);

	const attributes = Object.entries(model.config.attributes);
	const relationCount = Object.keys(model.config.relations ?? {}).length;
	const visibleAttrs = attributes.slice(0, MAX_VISIBLE_ATTRIBUTES);
	const overflowCount = attributes.length - visibleAttrs.length;

	return (
		<div
			className={`group/node w-64 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs transition-all duration-150 ${
				isSelected
					? "border-brand/60 ring-2 ring-brand/30"
					: "border-border hover:border-foreground/25"
			} ${isDimmed ? "opacity-35" : "opacity-100"}`}
		>
			<Handle
				id="left"
				type="target"
				position={Position.Left}
				className={handleClass}
			/>
			<Handle
				id="right"
				type="source"
				position={Position.Right}
				className={handleClass}
			/>

			<div className="flex items-center justify-between gap-2 border-b bg-surface/80 px-3 py-2">
				<div className="flex min-w-0 items-center gap-2">
					<span className="grid size-6 shrink-0 place-items-center rounded-md border border-brand/25 bg-brand/10 text-brand">
						<Table2 className="size-3.5" aria-hidden="true" />
					</span>
					<span className="truncate font-mono text-xs font-semibold text-foreground">
						{model.name}
					</span>
					{warningCount > 0 && (
						<span
							title={`${warningCount} relation ${warningCount === 1 ? "warning" : "warnings"}`}
							className="inline-flex size-2 shrink-0 rounded-full bg-amber-500"
						/>
					)}
				</div>

				<Link
					to="/models/$name"
					params={{ name: model.name }}
					aria-label={`Open ${model.name}`}
					title={`Open ${model.name}`}
					className="nodrag nopan inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
				>
					<ArrowUpRight className="size-3.5" aria-hidden="true" />
				</Link>
			</div>

			{showAttributes ? (
				attributes.length === 0 ? (
					<p className="px-3 py-2.5 text-[11px] text-muted-foreground">
						No attributes
					</p>
				) : (
					<div>
						<ul className="divide-y divide-border/50 px-3 py-1">
							{visibleAttrs.map(([attrName, attr]) => {
								const meta = TYPE_SHORT[attr.type];
								return (
									<li
										key={attrName}
										className="flex items-center justify-between gap-2 py-1 text-[11px]"
									>
										<span className="flex min-w-0 items-center gap-1.5">
											<span
												className={`size-1.5 shrink-0 rounded-full ${meta.dotClass}`}
												aria-hidden="true"
											/>
											<span className="truncate font-mono text-foreground/90">
												{attrName}
											</span>
											{attr.required && (
												<Asterisk
													className="size-2.5 shrink-0 text-amber-600 dark:text-amber-400"
													aria-hidden="true"
												/>
											)}
											{attr.unique && (
												<Fingerprint
													className="size-2.5 shrink-0 text-indigo-600 dark:text-indigo-400"
													aria-hidden="true"
												/>
											)}
										</span>
										<span className="shrink-0 font-mono text-[10px] text-muted-foreground">
											{meta.label}
										</span>
									</li>
								);
							})}
						</ul>
						{overflowCount > 0 && (
							<div className="border-t border-border/50 bg-surface/40 px-3 py-1 text-[10px] text-muted-foreground tabular-nums">
								+{overflowCount} more{" "}
								{overflowCount === 1 ? "attribute" : "attributes"}
							</div>
						)}
					</div>
				)
			) : (
				<div className="flex items-center justify-between px-3 py-2 text-[11px] text-muted-foreground tabular-nums">
					<span>
						{attributes.length} {attributes.length === 1 ? "field" : "fields"}
					</span>
					<span>
						{relationCount} {relationCount === 1 ? "rel" : "rels"}
					</span>
				</div>
			)}
		</div>
	);
});

export const MissingEntityNode = memo(function MissingEntityNode({
	id,
	data,
}: NodeProps & { data: MissingEntityNodeData }) {
	const { targetName } = data;
	const { connectedIds } = useDiagramContext();
	const isDimmed = connectedIds !== undefined && !connectedIds.has(id);

	return (
		<div
			className={`w-56 rounded-xl border border-dashed border-amber-500/45 bg-amber-500/6 px-3 py-2.5 text-amber-900 transition-opacity dark:text-amber-200 ${
				isDimmed ? "opacity-35" : "opacity-100"
			}`}
		>
			<Handle
				id="left"
				type="target"
				position={Position.Left}
				className="!size-2 !border-0 !bg-amber-500/60"
			/>
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0 space-y-0.5">
					<div className="flex items-center gap-1.5">
						<AlertTriangle
							className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
							aria-hidden="true"
						/>
						<span className="truncate font-mono text-xs font-semibold">
							{targetName}
						</span>
					</div>
					<p className="text-[11px] opacity-80">Missing entity</p>
				</div>
				<Link
					to="/models"
					search={{ new: true, name: targetName }}
					className="nodrag nopan inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/35 bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-brand/50 hover:text-brand"
				>
					<Plus className="size-3" aria-hidden="true" />
					Create
				</Link>
			</div>
		</div>
	);
});
