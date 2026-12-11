import { createFileRoute, Outlet } from "@tanstack/react-router";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { getModels } from "@/models.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/models")({
	head: () => ({ meta: [{ title: "Models | Firewake Studio" }] }),
	loader: () => getModels(),
	component: ModelsLayout,
});

function ModelsLayout() {
	const workspace = RootRoute.useLoaderData();
	const modelsResult = Route.useLoaderData();

	if (!workspace.success) {
		return (
			<div className="space-y-6">
				<header className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Data
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Models
					</h1>
				</header>
				<WorkspaceIssues issues={workspace.issues} />
			</div>
		);
	}

	if (!modelsResult.success) {
		return (
			<div className="space-y-6">
				<header className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Data
					</p>
					<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
						Models
					</h1>
				</header>
				<WorkspaceIssues
					issues={modelsResult.issues}
					title="Model validation failed"
					hint="Fix the model YAML file locally and reload."
					reloadLabel="Reload models"
				/>
			</div>
		);
	}

	return <Outlet />;
}
