import type {
	CoreRelationType,
	LoadedModel,
	RelationOnDeleteAction,
} from "@firewake/core";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	Background,
	BackgroundVariant,
	type Connection,
	ConnectionMode,
	Controls,
	Panel,
	ReactFlow,
	ReactFlowProvider,
	useEdgesState,
	useNodesState,
	useReactFlow,
} from "@xyflow/react";
import {
	CircleAlert,
	Eye,
	EyeOff,
	LayoutGrid,
	RotateCw,
	Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	ModelRelationForm,
	type RelationFormInitial,
} from "@/components/models/model-relation-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
	deleteModelRelation,
	type StudioRelationInput,
	saveModelRelation,
} from "@/models.functions";
import type { StudioModelWarning } from "@/models.server";
import {
	buildSchemaGraph,
	clearSavedPositions,
	getConnectedNodeIds,
	loadSavedPositions,
	MISSING_NODE_PREFIX,
	type RelationEdgeData,
	type SavedNodePositions,
	type SchemaEdge,
	type SchemaNode,
	saveNodePositions,
} from "./build-schema-graph";
import { DiagramContext } from "./diagram-context";
import { EntityNode, MissingEntityNode } from "./entity-node";
import { RelationEdge } from "./relation-edge";

const nodeTypes = {
	entity: EntityNode,
	missing: MissingEntityNode,
};

const edgeTypes = {
	relation: RelationEdge,
};

const FIT_VIEW_OPTIONS = {
	padding: 0.2,
	maxZoom: 1,
} as const;

export interface SchemaDiagramProps {
	workspaceName: string;
	models: readonly LoadedModel[];
	warnings: readonly StudioModelWarning[];
	relationTypes: readonly CoreRelationType[];
	onDeleteActions: readonly RelationOnDeleteAction[];
}

export function SchemaDiagram(props: SchemaDiagramProps) {
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	if (!mounted) {
		return (
			<div className="h-[calc(100svh-11rem)] min-h-[32rem] rounded-xl border bg-surface/50" />
		);
	}

	return (
		<ReactFlowProvider>
			<SchemaDiagramCanvas {...props} />
		</ReactFlowProvider>
	);
}

function SchemaDiagramCanvas({
	workspaceName,
	models,
	warnings,
	relationTypes,
	onDeleteActions,
}: SchemaDiagramProps) {
	const router = useRouter();
	const toast = useToast();
	const { fitView } = useReactFlow();
	const saveRelationFn = useServerFn(saveModelRelation);
	const deleteRelationFn = useServerFn(deleteModelRelation);

	const [showAttributes, setShowAttributes] = useState(true);
	const [selectedNodeId, setSelectedNodeId] = useState<string>();
	const [layoutVersion, setLayoutVersion] = useState(0);
	const savedPositionsRef = useRef<SavedNodePositions | null>(null);
	if (savedPositionsRef.current === null) {
		savedPositionsRef.current = loadSavedPositions(workspaceName);
	}

	const [editor, setEditor] = useState<{
		sourceModelName: string;
		revision: string;
		initial: RelationFormInitial;
	}>();
	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const [modalError, setModalError] = useState<string>();

	const openEdgeEditor = useCallback(
		(edgeData: RelationEdgeData) => {
			const sourceModel = models.find((m) => m.name === edgeData.sourceModel);
			if (!sourceModel) return;
			setModalError(undefined);
			setStale(false);
			setEditor({
				sourceModelName: sourceModel.name,
				revision: sourceModel.revision,
				initial: {
					mode: "edit",
					name: edgeData.relationName,
					relation: edgeData.relation,
				},
			});
		},
		[models],
	);

	const built = useMemo(() => {
		void layoutVersion;
		return buildSchemaGraph({
			models,
			warnings,
			showAttributes,
			savedPositions: savedPositionsRef.current ?? {},
		});
	}, [models, warnings, showAttributes, layoutVersion]);

	const [nodes, setNodes, onNodesChange] = useNodesState<SchemaNode>(
		built.nodes,
	);
	const [edges, setEdges, onEdgesChange] = useEdgesState<SchemaEdge>(
		built.edges,
	);

	useEffect(() => {
		setNodes(built.nodes);
		setEdges(built.edges);
	}, [built, setNodes, setEdges]);

	useEffect(() => {
		if (layoutVersion === 0) return;
		requestAnimationFrame(() => {
			void fitView({ ...FIT_VIEW_OPTIONS, duration: 250 });
		});
	}, [layoutVersion, fitView]);

	const interaction = useMemo(
		() => ({
			...(selectedNodeId !== undefined
				? {
						selectedNodeId,
						connectedIds: getConnectedNodeIds(built.edges, selectedNodeId),
					}
				: {}),
			onSelectEdge: openEdgeEditor,
		}),
		[selectedNodeId, built.edges, openEdgeEditor],
	);

	function handleNodeDragStop(_event: unknown, draggedNode: SchemaNode) {
		const activeIds = new Set(built.nodes.map((node) => node.id));
		const next: SavedNodePositions = {};
		for (const [id, pos] of Object.entries(savedPositionsRef.current ?? {})) {
			if (activeIds.has(id)) next[id] = pos;
		}
		next[draggedNode.id] = {
			x: Math.round(draggedNode.position.x),
			y: Math.round(draggedNode.position.y),
		};
		savedPositionsRef.current = next;
		saveNodePositions(workspaceName, next);
	}

	function handleAutoLayout() {
		clearSavedPositions(workspaceName);
		savedPositionsRef.current = {};
		setSelectedNodeId(undefined);
		setLayoutVersion((version) => version + 1);
	}

	function handleConnect(connection: Connection) {
		if (!connection.source || !connection.target) return;
		if (
			connection.source.startsWith(MISSING_NODE_PREFIX) ||
			connection.target.startsWith(MISSING_NODE_PREFIX)
		) {
			return;
		}
		const sourceModel = models.find((m) => m.name === connection.source);
		if (!sourceModel) return;

		const existingKeys = new Set([
			...Object.keys(sourceModel.config.attributes),
			...Object.keys(sourceModel.config.relations ?? {}),
		]);
		const suggestedName = existingKeys.has(connection.target)
			? ""
			: connection.target;

		setModalError(undefined);
		setStale(false);
		setEditor({
			sourceModelName: sourceModel.name,
			revision: sourceModel.revision,
			initial: {
				mode: "add",
				name: suggestedName,
				defaultTarget: connection.target,
			},
		});
	}

	async function handleSaveRelation(
		relationName: string,
		relation: StudioRelationInput,
	) {
		if (!editor || busy) return;
		const sourceModel = models.find((m) => m.name === editor.sourceModelName);
		if (!sourceModel) return;

		if (
			editor.initial.mode === "add" &&
			sourceModel.config.relations &&
			Object.hasOwn(sourceModel.config.relations, relationName)
		) {
			setModalError(
				`Relation "${relationName}" already exists on "${sourceModel.name}".`,
			);
			return;
		}

		setBusy(true);
		setModalError(undefined);
		try {
			const result = await saveRelationFn({
				data: {
					name: editor.sourceModelName,
					relationName,
					relation,
					revision: editor.revision,
				},
			});
			if (!result.success) {
				setStale(result.issues.some(({ code }) => code === "MODEL_CHANGED"));
				setModalError(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await router.invalidate({ sync: true });
			setEditor(undefined);
			setStale(false);
			toast.success(
				`${editor.initial.mode === "add" ? "Added" : "Updated"} relation "${editor.sourceModelName}.${relationName}".`,
			);
		} catch {
			setModalError("Could not save relation.");
		} finally {
			setBusy(false);
		}
	}

	async function handleRemoveRelation() {
		if (editor?.initial.mode !== "edit" || busy) return;
		setBusy(true);
		setModalError(undefined);
		try {
			const result = await deleteRelationFn({
				data: {
					name: editor.sourceModelName,
					relationName: editor.initial.name,
					revision: editor.revision,
				},
			});
			if (!result.success) {
				setStale(result.issues.some(({ code }) => code === "MODEL_CHANGED"));
				setModalError(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await router.invalidate({ sync: true });
			setEditor(undefined);
			setStale(false);
			toast.success(
				`Removed relation "${editor.sourceModelName}.${editor.initial.name}".`,
			);
		} catch {
			setModalError("Could not remove relation.");
		} finally {
			setBusy(false);
		}
	}

	async function handleReload() {
		setBusy(true);
		setModalError(undefined);
		try {
			await router.invalidate({ sync: true });
			setEditor(undefined);
			setStale(false);
		} catch {
			toast.error("Could not reload models.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<div className="h-[calc(100svh-11rem)] min-h-[32rem] overflow-hidden rounded-xl border bg-surface">
				<DiagramContext.Provider value={interaction}>
					<ReactFlow
						nodes={nodes}
						edges={edges}
						nodeTypes={nodeTypes}
						edgeTypes={edgeTypes}
						connectionMode={ConnectionMode.Loose}
						onNodesChange={onNodesChange}
						onEdgesChange={onEdgesChange}
						onNodeDragStop={handleNodeDragStop}
						onNodeClick={(_event, node) => {
							setSelectedNodeId((prev) =>
								prev === node.id ? undefined : node.id,
							);
						}}
						onEdgeClick={(_event, edge) => {
							if (edge.data) openEdgeEditor(edge.data);
						}}
						onPaneClick={() => setSelectedNodeId(undefined)}
						onConnect={handleConnect}
						fitView
						fitViewOptions={FIT_VIEW_OPTIONS}
						minZoom={0.25}
						maxZoom={1.75}
						proOptions={{ hideAttribution: true }}
					>
						<Background variant={BackgroundVariant.Dots} gap={20} size={1} />
						<Controls
							showInteractive={false}
							fitViewOptions={FIT_VIEW_OPTIONS}
						/>

						<Panel position="top-left" className="flex items-center gap-1.5">
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => setShowAttributes((prev) => !prev)}
								className="bg-card/95 shadow-2xs backdrop-blur-xs"
							>
								{showAttributes ? (
									<EyeOff aria-hidden="true" />
								) : (
									<Eye aria-hidden="true" />
								)}
								{showAttributes ? "Hide attributes" : "Show attributes"}
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={handleAutoLayout}
								className="bg-card/95 shadow-2xs backdrop-blur-xs"
							>
								<LayoutGrid aria-hidden="true" />
								Auto-layout
							</Button>
						</Panel>
					</ReactFlow>
				</DiagramContext.Provider>
			</div>

			<Dialog
				open={editor !== undefined}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setEditor(undefined);
						setModalError(undefined);
						setStale(false);
					}
				}}
			>
				<DialogContent className="sm:max-w-xl">
					{editor && (
						<>
							<DialogHeader>
								<div className="flex items-center justify-between gap-3 pr-6">
									<DialogTitle>
										{editor.initial.mode === "add"
											? `Add relation on ${editor.sourceModelName}`
											: `Edit ${editor.sourceModelName}.${editor.initial.name}`}
									</DialogTitle>
									{editor.initial.mode === "edit" && (
										<Button
											type="button"
											variant="ghost"
											size="xs"
											disabled={busy}
											onClick={() => void handleRemoveRelation()}
											className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
										>
											<Trash2 className="size-3.5" aria-hidden="true" />
											Remove
										</Button>
									)}
								</div>
							</DialogHeader>

							{modalError && (
								<Alert variant={stale ? "default" : "destructive"}>
									<CircleAlert aria-hidden="true" />
									<AlertDescription className="wrap-anywhere">
										{modalError}
									</AlertDescription>
								</Alert>
							)}
							{stale && (
								<div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() => void handleReload()}
									>
										<RotateCw aria-hidden="true" />
										Reload models
									</Button>
								</div>
							)}

							<ModelRelationForm
								key={`${editor.sourceModelName}:${editor.initial.mode}:${editor.initial.name}:${editor.initial.defaultTarget ?? ""}`}
								sourceModelName={editor.sourceModelName}
								allModels={models}
								initial={editor.initial}
								relationTypes={relationTypes}
								onDeleteActions={onDeleteActions}
								disabled={busy || stale}
								busy={busy}
								onSubmit={(relationName, relation) =>
									void handleSaveRelation(relationName, relation)
								}
								onCancel={() => {
									setEditor(undefined);
									setModalError(undefined);
									setStale(false);
								}}
							/>
						</>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}
