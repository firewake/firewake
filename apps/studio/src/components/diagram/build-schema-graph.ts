import dagre from "@dagrejs/dagre";
import type { LoadedModel, ModelRelation } from "@firewake/core";
import type { Edge, Node } from "@xyflow/react";
import type { StudioModelWarning } from "@/models.server";

export const MISSING_NODE_PREFIX = "__missing__:";
export const ENTITY_NODE_WIDTH = 256;
export const MISSING_NODE_WIDTH = 224;
export const MAX_VISIBLE_ATTRIBUTES = 8;

export interface EntityNodeData extends Record<string, unknown> {
	model: LoadedModel;
	showAttributes: boolean;
	warningCount: number;
}

export interface MissingEntityNodeData extends Record<string, unknown> {
	targetName: string;
}

export type SchemaNode =
	| Node<EntityNodeData, "entity">
	| Node<MissingEntityNodeData, "missing">;

export interface RelationEdgeData extends Record<string, unknown> {
	sourceModel: string;
	relationName: string;
	relation: ModelRelation;
	paired?: {
		targetModel: string;
		relationName: string;
		relation: ModelRelation;
	};
	isMissing: boolean;
	isSelfLoop: boolean;
	parallelIndex: number;
	parallelCount: number;
}

export type SchemaEdge = Edge<RelationEdgeData, "relation">;

export type SavedNodePositions = Record<string, { x: number; y: number }>;

function layoutStorageKey(workspaceName: string): string {
	return `firewake-studio-diagram-layout:${workspaceName}`;
}

export function loadSavedPositions(workspaceName: string): SavedNodePositions {
	try {
		const raw = localStorage.getItem(layoutStorageKey(workspaceName));
		if (!raw) return {};
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {};
		}
		const positions: SavedNodePositions = {};
		for (const [key, value] of Object.entries(parsed)) {
			if (
				value &&
				typeof value === "object" &&
				"x" in value &&
				"y" in value &&
				typeof value.x === "number" &&
				typeof value.y === "number" &&
				Number.isFinite(value.x) &&
				Number.isFinite(value.y)
			) {
				positions[key] = { x: value.x, y: value.y };
			}
		}
		return positions;
	} catch {
		return {};
	}
}

export function saveNodePositions(
	workspaceName: string,
	positions: SavedNodePositions,
): void {
	try {
		localStorage.setItem(
			layoutStorageKey(workspaceName),
			JSON.stringify(positions),
		);
	} catch {
		// Ignore storage quota / privacy mode errors.
	}
}

export function clearSavedPositions(workspaceName: string): void {
	try {
		localStorage.removeItem(layoutStorageKey(workspaceName));
	} catch {
		// Ignore storage errors.
	}
}

function unorderedPairKey(a: string, b: string): string {
	return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function estimateEntityHeight(
	model: LoadedModel,
	showAttributes: boolean,
): number {
	const headerHeight = 46;
	if (!showAttributes) return headerHeight + 34;

	const attrCount = Object.keys(model.config.attributes).length;
	const visibleRows = Math.min(attrCount, MAX_VISIBLE_ATTRIBUTES);
	const hasOverflow = attrCount > MAX_VISIBLE_ATTRIBUTES;
	const rowsHeight = visibleRows === 0 ? 34 : visibleRows * 28 + 8;
	return headerHeight + rowsHeight + (hasOverflow ? 26 : 0);
}

export function buildSchemaGraph({
	models,
	warnings,
	showAttributes,
	savedPositions,
}: {
	models: readonly LoadedModel[];
	warnings: readonly StudioModelWarning[];
	showAttributes: boolean;
	savedPositions: SavedNodePositions;
}): { nodes: SchemaNode[]; edges: SchemaEdge[] } {
	const modelByName = new Map(models.map((model) => [model.name, model]));
	const missingTargets = new Set<string>();

	const warningCounts = new Map<string, number>();
	for (const warning of warnings) {
		if (!warning.modelName) continue;
		warningCounts.set(
			warning.modelName,
			(warningCounts.get(warning.modelName) ?? 0) + 1,
		);
	}

	// Build edges, collapsing reciprocal inverse pairs into one unified edge.
	const consumedRelations = new Set<string>();
	const rawEdges: Array<{
		id: string;
		source: string;
		target: string;
		data: RelationEdgeData;
	}> = [];

	for (const model of models) {
		for (const [relName, rel] of Object.entries(model.config.relations ?? {})) {
			const edgeKey = `${model.name}.${relName}`;
			if (consumedRelations.has(edgeKey)) continue;

			const targetModel = modelByName.get(rel.target);
			if (!targetModel) {
				missingTargets.add(rel.target);
				const missingId = `${MISSING_NODE_PREFIX}${rel.target}`;
				rawEdges.push({
					id: `${model.name}.${relName}->${missingId}`,
					source: model.name,
					target: missingId,
					data: {
						sourceModel: model.name,
						relationName: relName,
						relation: rel,
						isMissing: true,
						isSelfLoop: false,
						parallelIndex: 0,
						parallelCount: 1,
					},
				});
				continue;
			}

			let paired: RelationEdgeData["paired"];
			if (rel.inverse !== undefined) {
				const reciprocal = targetModel.config.relations?.[rel.inverse];
				const reciprocalKey = `${targetModel.name}.${rel.inverse}`;
				if (
					reciprocal &&
					reciprocal.target === model.name &&
					(reciprocal.inverse === undefined ||
						reciprocal.inverse === relName) &&
					reciprocalKey !== edgeKey
				) {
					consumedRelations.add(reciprocalKey);
					paired = {
						targetModel: targetModel.name,
						relationName: rel.inverse,
						relation: reciprocal,
					};
				}
			}

			consumedRelations.add(edgeKey);
			rawEdges.push({
				id: `${model.name}.${relName}->${rel.target}`,
				source: model.name,
				target: rel.target,
				data: {
					sourceModel: model.name,
					relationName: relName,
					relation: rel,
					...(paired ? { paired } : {}),
					isMissing: false,
					isSelfLoop: model.name === rel.target,
					parallelIndex: 0,
					parallelCount: 1,
				},
			});
		}
	}

	// Group parallel edges between the same unordered pair so curves/labels offset cleanly.
	const pairGroups = new Map<string, number[]>();
	rawEdges.forEach((edge, idx) => {
		if (edge.data.isSelfLoop) return;
		const key = unorderedPairKey(edge.source, edge.target);
		const group = pairGroups.get(key) ?? [];
		group.push(idx);
		pairGroups.set(key, group);
	});

	const edges: SchemaEdge[] = rawEdges.map((edge, idx) => {
		const group = edge.data.isSelfLoop
			? [idx]
			: (pairGroups.get(unorderedPairKey(edge.source, edge.target)) ?? [idx]);
		return {
			id: edge.id,
			source: edge.source,
			target: edge.target,
			type: "relation",
			data: {
				...edge.data,
				parallelIndex: group.indexOf(idx),
				parallelCount: group.length,
			},
		};
	});

	// Compute Dagre LR auto-layout.
	const graph = new dagre.graphlib.Graph();
	graph.setDefaultEdgeLabel(() => ({}));
	graph.setGraph({
		rankdir: "LR",
		nodesep: 84,
		ranksep: 230,
		marginx: 40,
		marginy: 40,
	});

	const nodeSizes = new Map<string, { width: number; height: number }>();
	for (const model of models) {
		const size = {
			width: ENTITY_NODE_WIDTH,
			height: estimateEntityHeight(model, showAttributes),
		};
		nodeSizes.set(model.name, size);
		graph.setNode(model.name, size);
	}

	const sortedMissing = [...missingTargets].sort((a, b) => a.localeCompare(b));
	for (const target of sortedMissing) {
		const id = `${MISSING_NODE_PREFIX}${target}`;
		const size = { width: MISSING_NODE_WIDTH, height: 84 };
		nodeSizes.set(id, size);
		graph.setNode(id, size);
	}

	for (const edge of edges) {
		if (edge.source !== edge.target) {
			graph.setEdge(edge.source, edge.target);
		}
	}

	dagre.layout(graph);

	const positionFor = (id: string) => {
		const saved = savedPositions[id];
		if (saved) return saved;
		const positioned = graph.node(id);
		const size = nodeSizes.get(id) ?? { width: ENTITY_NODE_WIDTH, height: 120 };
		return {
			x: Math.round((positioned?.x ?? 0) - size.width / 2),
			y: Math.round((positioned?.y ?? 0) - size.height / 2),
		};
	};

	const entityNodes: SchemaNode[] = models.map((model) => ({
		id: model.name,
		type: "entity",
		position: positionFor(model.name),
		data: {
			model,
			showAttributes,
			warningCount: warningCounts.get(model.name) ?? 0,
		},
	}));

	const missingNodes: SchemaNode[] = sortedMissing.map((target) => {
		const id = `${MISSING_NODE_PREFIX}${target}`;
		return {
			id,
			type: "missing",
			position: positionFor(id),
			data: { targetName: target },
		};
	});

	return {
		nodes: [...entityNodes, ...missingNodes],
		edges,
	};
}

export function getConnectedNodeIds(
	edges: readonly SchemaEdge[],
	selectedNodeId: string,
): Set<string> {
	const connected = new Set<string>([selectedNodeId]);
	for (const edge of edges) {
		if (edge.source === selectedNodeId) connected.add(edge.target);
		if (edge.target === selectedNodeId) connected.add(edge.source);
	}
	return connected;
}
