import type { CoreAttributeType, LoadedModel } from "@firewake/core";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleAlert, Database, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ModelDetail } from "@/components/models/model-detail";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { createWorkspaceModel, getModels } from "@/models.functions";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/models")({
	head: () => ({ meta: [{ title: "Models | Firewake Studio" }] }),
	loader: () => getModels(),
	component: ModelsPage,
});

function ModelsPage() {
	const workspace = RootRoute.useLoaderData();
	const modelsResult = Route.useLoaderData();

	return (
		<div className="space-y-7">
			<header className="space-y-2">
				<p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
					Workspace
				</p>
				<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
					Models
				</h1>
				<p className="text-muted-foreground">
					Inspect and manage entity models from <code>firewake/models/</code>.
				</p>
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
			) : (
				<ModelsManager
					models={modelsResult.models}
					attributeTypes={modelsResult.attributeTypes}
				/>
			)}
		</div>
	);
}

function ModelsManager({
	models,
	attributeTypes,
}: {
	models: readonly LoadedModel[];
	attributeTypes: readonly CoreAttributeType[];
}) {
	const router = useRouter();
	const createFn = useServerFn(createWorkspaceModel);

	const [selectedName, setSelectedName] = useState<string | undefined>(
		() => models[0]?.name,
	);
	const [newName, setNewName] = useState("");
	const [newDescription, setNewDescription] = useState("");
	const [creating, setCreating] = useState(false);
	const [createError, setCreateError] = useState<string>();
	const [statusMessage, setStatusMessage] = useState<string>();

	const activeModel =
		models.find((model) => model.name === selectedName) ?? models[0];

	async function handleCreate(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (creating) return;
		const trimmedName = newName.trim();
		if (!trimmedName) return;

		setCreating(true);
		setCreateError(undefined);
		setStatusMessage(undefined);

		try {
			const trimmedDescription = newDescription.trim();
			const result = await createFn({
				data: {
					name: trimmedName,
					...(trimmedDescription ? { description: trimmedDescription } : {}),
				},
			});
			if (!result.success) {
				setCreateError(result.issues.map((issue) => issue.message).join(" "));
				return;
			}
			setNewName("");
			setNewDescription("");
			setSelectedName(result.model.name);
			setStatusMessage(`Created model "${result.model.name}".`);
			await router.invalidate({ sync: true });
		} catch {
			setCreateError("Could not create the model.");
		} finally {
			setCreating(false);
		}
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Create entity</CardTitle>
					<CardDescription>
						Adds a new starter YAML file under <code>firewake/models/</code>.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<form
						className="flex flex-col gap-3 sm:flex-row sm:items-end"
						onSubmit={(event) => void handleCreate(event)}
					>
						<div className="flex-1 space-y-1.5">
							<Label htmlFor="new-model-name">Entity name</Label>
							<Input
								id="new-model-name"
								placeholder="product"
								value={newName}
								onChange={(event) => {
									setNewName(event.currentTarget.value);
									setCreateError(undefined);
								}}
								disabled={creating}
								required
							/>
						</div>
						<div className="flex-1 space-y-1.5">
							<Label htmlFor="new-model-description">
								Description (optional)
							</Label>
							<Input
								id="new-model-description"
								placeholder="Short description"
								value={newDescription}
								onChange={(event) =>
									setNewDescription(event.currentTarget.value)
								}
								disabled={creating}
							/>
						</div>
						<Button type="submit" disabled={creating || !newName.trim()}>
							<Plus aria-hidden="true" />
							{creating ? "Creating…" : "Create entity"}
						</Button>
					</form>
					{createError && (
						<Alert variant="destructive">
							<CircleAlert aria-hidden="true" />
							<AlertDescription className="wrap-anywhere">
								{createError}
							</AlertDescription>
						</Alert>
					)}
				</CardContent>
			</Card>

			{statusMessage && (
				<p role="status" className="text-sm text-muted-foreground">
					{statusMessage}
				</p>
			)}

			{models.length === 0 ? (
				<Card>
					<CardContent className="py-10 text-center text-sm text-muted-foreground">
						<Database
							className="mx-auto mb-3 size-6 opacity-50"
							aria-hidden="true"
						/>
						<p>No entity models yet.</p>
						<p className="mt-1">
							Create one above or run{" "}
							<code>firewake model create &lt;name&gt;</code>.
						</p>
					</CardContent>
				</Card>
			) : (
				<div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
					<Card className="h-fit">
						<CardHeader className="pb-3">
							<CardTitle className="text-base">
								Entities ({models.length})
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-1">
							{models.map((model) => {
								const count = Object.keys(model.config.attributes).length;
								const isSelected = activeModel?.name === model.name;
								return (
									<button
										key={model.name}
										type="button"
										onClick={() => {
											setSelectedName(model.name);
											setStatusMessage(undefined);
										}}
										aria-current={isSelected ? "true" : undefined}
										className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
											isSelected
												? "bg-muted font-medium text-foreground"
												: "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
										}`}
									>
										<span className="truncate">{model.name}</span>
										<Badge variant="secondary">{count}</Badge>
									</button>
								);
							})}
						</CardContent>
					</Card>

					{activeModel && (
						<ModelDetail
							key={activeModel.name}
							model={activeModel}
							attributeTypes={attributeTypes}
							onStatus={setStatusMessage}
							onDeleted={(deletedName) => {
								const remaining = models.find((m) => m.name !== deletedName);
								setSelectedName(remaining?.name);
							}}
						/>
					)}
				</div>
			)}
		</div>
	);
}
