import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Database } from "lucide-react";
import { ModelDetail } from "@/components/models/model-detail";
import { Button } from "@/components/ui/button";
import { Route as ModelsRoute } from "./models";

export const Route = createFileRoute("/models/$name")({
	head: ({ params }) => ({
		meta: [{ title: `${params.name} | Models | Firewake Studio` }],
	}),
	component: ModelDetailPage,
});

function ModelDetailPage() {
	const { name } = Route.useParams();
	const modelsResult = ModelsRoute.useLoaderData();
	const navigate = useNavigate();

	if (!modelsResult.success) return null;

	const model = modelsResult.models.find((item) => item.name === name);

	if (!model) {
		return (
			<div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-surface/40 px-6 py-16 text-center">
				<div className="grid size-11 place-items-center rounded-xl border bg-card text-muted-foreground">
					<Database className="size-5" aria-hidden="true" />
				</div>
				<div className="space-y-1">
					<p className="text-sm font-medium">
						Entity <code className="font-mono">{name}</code> not found
					</p>
					<p className="text-xs text-muted-foreground">
						It may have been renamed or deleted.
					</p>
				</div>
				<Button asChild variant="outline" size="sm" className="mt-1">
					<Link to="/models" search={{}}>
						<ArrowLeft aria-hidden="true" />
						Back to models
					</Link>
				</Button>
			</div>
		);
	}

	return (
		<ModelDetail
			key={model.name}
			model={model}
			allModels={modelsResult.models}
			warnings={modelsResult.warnings}
			attributeTypes={modelsResult.attributeTypes}
			relationTypes={modelsResult.relationTypes}
			onDeleteActions={modelsResult.onDeleteActions}
			onDeleted={() => {
				void navigate({ to: "/models", search: {}, replace: true });
			}}
		/>
	);
}
