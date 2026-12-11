import type { LoadedModel } from "@firewake/core";
import {
	createFileRoute,
	Link,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	AlertTriangle,
	ArrowRight,
	CircleAlert,
	Database,
	Network,
	Plus,
	Table2,
	Trash2,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { DeleteModelDialog } from "@/components/models/delete-model-dialog";
import { getIncomingReferences } from "@/components/models/model-helpers";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TableSearch,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { createWorkspaceModel, deleteWorkspaceModel } from "@/models.functions";
import type { StudioModelWarning } from "@/models.server";
import { Route as ModelsRoute } from "./models";

export interface ModelsIndexSearch {
	new?: boolean;
	name?: string;
}

export const Route = createFileRoute("/models/")({
	validateSearch: (search: Record<string, unknown>): ModelsIndexSearch => {
		const openNew =
			search.new === true || search.new === "true" || search.new === "1"
				? true
				: undefined;
		const name =
			typeof search.name === "string" && search.name.trim().length > 0
				? search.name.trim()
				: undefined;
		return {
			...(openNew !== undefined ? { new: openNew } : {}),
			...(name !== undefined ? { name } : {}),
		};
	},
	component: ModelsListPage,
});

function ModelsListPage() {
	const modelsResult = ModelsRoute.useLoaderData();
	if (!modelsResult.success) return null;

	return (
		<ModelsList models={modelsResult.models} warnings={modelsResult.warnings} />
	);
}

function ModelsList({
	models,
	warnings,
}: {
	models: readonly LoadedModel[];
	warnings: readonly StudioModelWarning[];
}) {
	const router = useRouter();
	const navigate = useNavigate();
	const search = Route.useSearch();
	const toast = useToast();
	const createFn = useServerFn(createWorkspaceModel);
	const deleteFn = useServerFn(deleteWorkspaceModel);

	const [createOpen, setCreateOpen] = useState(Boolean(search.new));
	const [newName, setNewName] = useState(search.name ?? "");
	const [newDescription, setNewDescription] = useState("");
	const [creating, setCreating] = useState(false);
	const [createError, setCreateError] = useState<string>();

	const [deleteTarget, setDeleteTarget] = useState<LoadedModel>();
	const [deleting, setDeleting] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");

	const normalizedSearch = searchQuery.trim().toLowerCase();
	const filteredModels = normalizedSearch
		? models.filter((model) =>
				model.name.toLowerCase().includes(normalizedSearch),
			)
		: models;

	useEffect(() => {
		if (search.new) {
			setCreateOpen(true);
			setNewName(search.name ?? "");
			setNewDescription("");
			setCreateError(undefined);
		}
	}, [search.new, search.name]);

	function openCreateDialog() {
		setNewName("");
		setNewDescription("");
		setCreateError(undefined);
		setCreateOpen(true);
	}

	function closeCreateDialog() {
		setCreateOpen(false);
		setNewName("");
		setNewDescription("");
		setCreateError(undefined);
		if (search.new || search.name) {
			void navigate({
				to: "/models",
				search: {},
				replace: true,
			});
		}
	}

	async function handleCreate(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (creating) return;
		const trimmedName = newName.trim();
		if (!trimmedName) return;

		setCreating(true);
		setCreateError(undefined);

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
			await router.invalidate({ sync: true });
			setNewName("");
			setNewDescription("");
			setCreateOpen(false);
			toast.success(`Created model "${result.model.name}".`);
			void navigate({
				to: "/models/$name",
				params: { name: result.model.name },
			});
		} catch {
			setCreateError("Could not create the model.");
		} finally {
			setCreating(false);
		}
	}

	async function handleDelete(model: LoadedModel) {
		if (deleting) return;
		setDeleting(true);
		try {
			const result = await deleteFn({
				data: { name: model.name, revision: model.revision },
			});
			if (!result.success) {
				toast.error(result.issues.map((issue) => issue.message).join(" "));
				return;
			}
			setDeleteTarget(undefined);
			await router.invalidate({ sync: true });
			toast.success(`Deleted model "${model.name}".`);
		} catch {
			toast.error(`Could not delete "${model.name}".`);
		} finally {
			setDeleting(false);
		}
	}

	const deleteIncomingRefs = deleteTarget
		? getIncomingReferences(models, deleteTarget.name)
		: [];

	return (
		<div className="space-y-6">
			<header className="flex flex-wrap items-start justify-between gap-4 border-b pb-6">
				<div className="space-y-1">
					<p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
						Data
					</p>
					<div className="flex items-center gap-2.5">
						<h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
							Models
						</h1>
						<span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
							{models.length}
						</span>
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button asChild variant="outline" size="sm">
						<Link to="/diagram">
							<Network aria-hidden="true" />
							Diagram
						</Link>
					</Button>
					<Button type="button" size="sm" onClick={openCreateDialog}>
						<Plus aria-hidden="true" />
						New entity
					</Button>
				</div>
			</header>

			{models.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-surface/40 px-6 py-16 text-center">
					<div className="grid size-11 place-items-center rounded-xl border bg-card text-muted-foreground shadow-2xs">
						<Database className="size-5" aria-hidden="true" />
					</div>
					<div className="space-y-1">
						<p className="text-sm font-medium">No entity models yet</p>
						<p className="max-w-xs text-xs text-muted-foreground">
							Create your first entity or run{" "}
							<code className="rounded bg-muted px-1 py-0.5">
								firewake model create &lt;name&gt;
							</code>
							.
						</p>
					</div>
					<Button
						type="button"
						size="sm"
						className="mt-1"
						onClick={openCreateDialog}
					>
						<Plus aria-hidden="true" />
						Create entity
					</Button>
				</div>
			) : (
				<div className="space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<TableSearch
							value={searchQuery}
							onChange={setSearchQuery}
							placeholder="Filter entities…"
							ariaLabel="Filter entities by name"
						/>
						{normalizedSearch && (
							<span className="text-xs text-muted-foreground tabular-nums">
								{filteredModels.length} of {models.length}
							</span>
						)}
					</div>
					<Table className="min-w-[48rem] table-fixed">
						<colgroup>
							<col className="w-[22%]" />
							<col className="w-[28%]" />
							<col />
							<col className="w-[12%]" />
							<col className="w-24" />
						</colgroup>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Entity</TableHead>
								<TableHead>Description</TableHead>
								<TableHead>Attributes</TableHead>
								<TableHead>Relations</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{filteredModels.length === 0 ? (
								<TableRow className="hover:bg-transparent">
									<TableCell
										colSpan={5}
										className="py-8 text-center text-xs text-muted-foreground"
									>
										No entities matching &ldquo;{searchQuery.trim()}&rdquo;.
									</TableCell>
								</TableRow>
							) : (
								filteredModels.map((model) => {
									const attrNames = Object.keys(model.config.attributes);
									const attrCount = attrNames.length;
									const preview = attrNames.slice(0, 4);
									const overflow = attrCount - preview.length;
									const relCount = Object.keys(
										model.config.relations ?? {},
									).length;
									const modelWarnings = warnings.filter(
										(warning) => warning.modelName === model.name,
									);

									return (
										<TableRow key={model.name} className="group">
											<TableCell>
												<Link
													to="/models/$name"
													params={{ name: model.name }}
													className="inline-flex max-w-full items-center gap-2.5 font-mono text-[13px] font-medium text-foreground transition-colors hover:text-brand"
												>
													<span className="grid size-7 shrink-0 place-items-center rounded-md border border-border/80 bg-surface text-muted-foreground transition-colors group-hover:border-brand/30 group-hover:text-brand">
														<Table2 className="size-3.5" aria-hidden="true" />
													</span>
													<span className="truncate">{model.name}</span>
												</Link>
											</TableCell>

											<TableCell>
												{model.config.description ? (
													<p className="truncate text-sm text-muted-foreground">
														{model.config.description}
													</p>
												) : (
													<span className="text-xs text-muted-foreground/50">
														—
													</span>
												)}
											</TableCell>

											<TableCell>
												<div className="flex flex-wrap items-center gap-1.5">
													<span className="rounded-md bg-muted/80 px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
														{attrCount}
													</span>
													{preview.map((attr) => (
														<code
															key={attr}
															className="hidden rounded border border-border/70 bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-block"
														>
															{attr}
														</code>
													))}
													{overflow > 0 && (
														<Tooltip>
															<TooltipTrigger asChild>
																<span className="hidden cursor-default rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums sm:inline-block">
																	+{overflow}
																</span>
															</TooltipTrigger>
															<TooltipContent>
																<p className="font-mono text-[11px]">
																	{attrNames.join(", ")}
																</p>
															</TooltipContent>
														</Tooltip>
													)}
												</div>
											</TableCell>

											<TableCell className="whitespace-nowrap">
												<div className="inline-flex items-center gap-1.5">
													{relCount > 0 ? (
														<span className="rounded-md bg-muted/80 px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
															{relCount}
														</span>
													) : (
														<span className="text-xs text-muted-foreground/50">
															—
														</span>
													)}
													{modelWarnings.length > 0 && (
														<Tooltip>
															<TooltipTrigger asChild>
																<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 tabular-nums dark:text-amber-300">
																	<AlertTriangle
																		className="size-3"
																		aria-hidden="true"
																	/>
																	{modelWarnings.length}
																</span>
															</TooltipTrigger>
															<TooltipContent>
																<div className="space-y-1">
																	{modelWarnings.map((warning) => (
																		<p key={warning.message}>
																			{warning.message}
																		</p>
																	))}
																</div>
															</TooltipContent>
														</Tooltip>
													)}
												</div>
											</TableCell>

											<TableCell className="text-right whitespace-nowrap">
												<div className="inline-flex items-center gap-1">
													<Tooltip>
														<TooltipTrigger asChild>
															<Button
																asChild
																variant="ghost"
																size="icon-xs"
																className="text-muted-foreground hover:text-foreground"
															>
																<Link
																	to="/models/$name"
																	params={{ name: model.name }}
																	aria-label={`Open ${model.name}`}
																>
																	<ArrowRight
																		className="size-3.5"
																		aria-hidden="true"
																	/>
																</Link>
															</Button>
														</TooltipTrigger>
														<TooltipContent>Open entity</TooltipContent>
													</Tooltip>

													<Tooltip>
														<TooltipTrigger asChild>
															<Button
																type="button"
																variant="ghost"
																size="icon-xs"
																aria-label={`Delete ${model.name}`}
																onClick={() => setDeleteTarget(model)}
																className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
															>
																<Trash2
																	className="size-3.5"
																	aria-hidden="true"
																/>
															</Button>
														</TooltipTrigger>
														<TooltipContent>Delete entity</TooltipContent>
													</Tooltip>
												</div>
											</TableCell>
										</TableRow>
									);
								})
							)}
						</TableBody>
					</Table>
				</div>
			)}

			<Dialog
				open={createOpen}
				onOpenChange={(open) => {
					if (!open) closeCreateDialog();
					else setCreateOpen(true);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>New entity</DialogTitle>
					</DialogHeader>

					<form
						className="space-y-4"
						onSubmit={(event) => void handleCreate(event)}
					>
						<div className="space-y-1.5">
							<Label htmlFor="new-model-name">Name</Label>
							<Input
								id="new-model-name"
								placeholder="product"
								value={newName}
								onChange={(event) => {
									setNewName(event.currentTarget.value);
									setCreateError(undefined);
								}}
								disabled={creating}
								autoFocus
								className="font-mono"
								required
							/>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="new-model-description">
								Description{" "}
								<span className="font-normal text-muted-foreground">
									(optional)
								</span>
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

						{createError && (
							<Alert variant="destructive">
								<CircleAlert aria-hidden="true" />
								<AlertDescription className="wrap-anywhere">
									{createError}
								</AlertDescription>
							</Alert>
						)}

						<DialogFooter>
							<Button
								type="button"
								variant="ghost"
								disabled={creating}
								onClick={closeCreateDialog}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={creating || !newName.trim()}>
								<Plus aria-hidden="true" />
								{creating ? "Creating…" : "Create entity"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<DeleteModelDialog
				modelName={deleteTarget?.name}
				incomingRefs={deleteIncomingRefs}
				busy={deleting}
				open={deleteTarget !== undefined}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(undefined);
				}}
				onConfirm={() => {
					if (deleteTarget) void handleDelete(deleteTarget);
				}}
			/>
		</div>
	);
}
