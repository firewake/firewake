import type { CoreRelationType } from "@firewake/core";
import {
	BaseEdge,
	EdgeLabelRenderer,
	type EdgeProps,
	getSmoothStepPath,
	useInternalNode,
} from "@xyflow/react";
import { memo } from "react";
import type { RelationEdgeData } from "./build-schema-graph";
import { useDiagramContext } from "./diagram-context";

const CARDINALITY_SHORT: Record<
	CoreRelationType,
	{ label: string; pillClass: string }
> = {
	"one-to-one": {
		label: "1:1",
		pillClass: "text-emerald-700 dark:text-emerald-300",
	},
	"one-to-many": {
		label: "1:N",
		pillClass: "text-sky-700 dark:text-sky-300",
	},
	"many-to-one": {
		label: "N:1",
		pillClass: "text-violet-700 dark:text-violet-300",
	},
	"many-to-many": {
		label: "M:N",
		pillClass: "text-indigo-700 dark:text-indigo-300",
	},
};

export const RelationEdge = memo(function RelationEdge({
	id,
	source,
	target,
	sourceX,
	sourceY,
	targetX,
	targetY,
	sourcePosition,
	targetPosition,
	data,
	selected,
}: EdgeProps & { data?: RelationEdgeData }) {
	const { selectedNodeId, onSelectEdge } = useDiagramContext();
	const sourceNode = useInternalNode(source);

	if (!data) return null;

	const {
		relationName,
		relation,
		paired,
		isMissing,
		isSelfLoop,
		parallelIndex,
		parallelCount,
	} = data;

	const touchesSelected =
		selectedNodeId !== undefined &&
		(source === selectedNodeId || target === selectedNodeId);
	const isDimmed = selectedNodeId !== undefined && !touchesSelected;

	let edgePath: string;
	let labelX: number;
	let labelY: number;

	if (isSelfLoop) {
		const nodeTopY =
			sourceNode?.internals.positionAbsolute.y ??
			Math.min(sourceY, targetY) - 60;
		const loopTop = nodeTopY - 56;
		edgePath = `M ${sourceX} ${sourceY} C ${sourceX + 75} ${loopTop}, ${targetX - 75} ${loopTop}, ${targetX} ${targetY}`;
		labelX = (sourceX + targetX) / 2;
		labelY = loopTop + 14;
	} else if (parallelCount > 1) {
		const offset = (parallelIndex - (parallelCount - 1) / 2) * 48;
		const midX = (sourceX + targetX) / 2;
		const midY = (sourceY + targetY) / 2 + offset;
		edgePath = `M ${sourceX} ${sourceY} Q ${midX} ${midY}, ${targetX} ${targetY}`;
		labelX = (sourceX + 2 * midX + targetX) / 4;
		labelY = (sourceY + 2 * midY + targetY) / 4;
	} else {
		[edgePath, labelX, labelY] = getSmoothStepPath({
			sourceX,
			sourceY,
			sourcePosition,
			targetX,
			targetY,
			targetPosition,
			borderRadius: 12,
		});
	}

	const active = Boolean(selected || touchesSelected);
	const strokeColor = isMissing
		? "oklch(0.75 0.16 75)"
		: active
			? "var(--brand)"
			: "var(--xy-edge-stroke-default)";

	const meta = CARDINALITY_SHORT[relation.type];
	const labelText = paired
		? `${relationName} ↔ ${paired.relationName}`
		: relationName;

	return (
		<>
			<BaseEdge
				id={id}
				path={edgePath}
				style={{
					stroke: strokeColor,
					strokeWidth: active ? 2 : 1.5,
					strokeDasharray: isMissing ? "5 4" : undefined,
					opacity: isDimmed ? 0.2 : 1,
					transition: "stroke 150ms ease, opacity 150ms ease",
				}}
			/>

			<EdgeLabelRenderer>
				<div
					style={{
						position: "absolute",
						transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
						pointerEvents: "all",
					}}
					className={`nodrag nopan transition-opacity duration-150 ${
						isDimmed ? "opacity-25" : "opacity-100"
					}`}
				>
					<button
						type="button"
						onClick={(event) => {
							event.stopPropagation();
							onSelectEdge(data);
						}}
						className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap shadow-xs transition-colors ${
							isMissing
								? "border-amber-500/40 bg-card text-amber-800 dark:text-amber-300"
								: active
									? "border-brand/50 bg-card text-foreground"
									: "border-border bg-card/95 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
						}`}
					>
						<span className={`font-mono font-semibold ${meta.pillClass}`}>
							{meta.label}
						</span>
						<span className="max-w-52 truncate font-mono">{labelText}</span>
					</button>
				</div>
			</EdgeLabelRenderer>
		</>
	);
});
