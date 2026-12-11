import { createContext, useContext } from "react";
import type { RelationEdgeData } from "./build-schema-graph";

export interface DiagramInteraction {
	selectedNodeId?: string;
	connectedIds?: ReadonlySet<string>;
	onSelectEdge: (data: RelationEdgeData) => void;
}

export const DiagramContext = createContext<DiagramInteraction>({
	onSelectEdge: () => undefined,
});

export function useDiagramContext(): DiagramInteraction {
	return useContext(DiagramContext);
}
