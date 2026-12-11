import { createFileRoute, Link } from "@tanstack/react-router";
import { Database, Network, Plus, Table2 } from "lucide-react";
import { SchemaDiagram } from "@/components/diagram/schema-diagram";
import { Button } from "@/components/ui/button";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { getModels } from "@/models.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/diagram")({
	head: () => ({ meta: [{ title: "Diagram | Firewake Studio" }] }),
	loader: () => getModels(),
	component: DiagramPage,
});

function DiagramPage() {
	const workspace = RootRoute.useLoaderData();
	const modelsResult = Route.useLoaderData();

	if (!workspace.success || !modelsResult.success) {
		return (
			<div className="space-y-6">
				<header className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Data
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Diagram
					</h1>
				</header>
				{!workspace.success ? (
					<WorkspaceIssues issues={workspace.issues} />
				) : !modelsResult.success ? (
					<WorkspaceIssues
						issues={modelsResult.issues}
						title="Model validation failed"
						hint="Fix the model YAML file locally and reload."
						reloadLabel="Reload models"
					/>
				) : null}
			</div>
		);
	}

	const totalRelations = modelsResult.models.reduce(
		(sum, model) => sum + Object.keys(model.config.relations ?? {}).length,
		0,
	);

	return (
		<div className="space-y-5">
			<header className="flex flex-wrap items-start justify-between gap-4">
				<div className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Data
					</p>
					<div className="flex flex-wrap items-center gap-2.5">
						<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
							Diagram
						</h1>
						<span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
							{`${modelsResult.models.length} ${modelsResult.models.length === 1 ? "entity" : "entities"} · ${totalRelations} ${totalRelations === 1 ? "relation" : "relations"}`}
						</span>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button asChild variant="outline" size="sm">
						<Link to="/models" search={{}}>
							<Table2 aria-hidden="true" />
							Table view
						</Link>
					</Button>
					<Button asChild size="sm">
						<Link to="/models" search={{ new: true }}>
							<Plus aria-hidden="true" />
							New entity
						</Link>
					</Button>
				</div>
			</header>

			{modelsResult.models.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-surface/40 px-6 py-16 text-center">
					<div className="grid size-11 place-items-center rounded-xl border bg-card text-muted-foreground shadow-2xs">
						<Network className="size-5" aria-hidden="true" />
					</div>
					<div className="space-y-1">
						<p className="text-sm font-medium">No entities to visualize yet</p>
						<p className="max-w-xs text-xs text-muted-foreground">
							Create entity models to inspect and connect relationships
							visually.
						</p>
					</div>
					<Button asChild size="sm" className="mt-1">
						<Link to="/models" search={{ new: true }}>
							<Database aria-hidden="true" />
							Create entity
						</Link>
					</Button>
				</div>
			) : (
				<SchemaDiagram
					workspaceName={workspace.config.name}
					models={modelsResult.models}
					warnings={modelsResult.warnings}
					relationTypes={modelsResult.relationTypes}
					onDeleteActions={modelsResult.onDeleteActions}
				/>
			)}
		</div>
	);
}
