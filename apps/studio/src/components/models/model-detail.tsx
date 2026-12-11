import type {
	CoreAttributeType,
	CoreRelationType,
	LoadedModel,
	RelationOnDeleteAction,
} from "@firewake/core";
import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ChevronRight,
	CircleAlert,
	FileCode2,
	Pencil,
	Plus,
	RotateCw,
	Table2,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import {
	deleteModelAttribute,
	deleteModelRelation,
	deleteWorkspaceModel,
	type StudioAttributeInput,
	type StudioRelationInput,
	saveModelAttribute,
	saveModelDescription,
	saveModelRelation,
} from "@/models.functions";
import type { StudioModelWarning } from "@/models.server";
import { DeleteModelDialog } from "./delete-model-dialog";
import {
	type AttributeFormInitial,
	ModelAttributeForm,
} from "./model-attribute-form";
import { ModelAttributesTable } from "./model-attributes-table";
import { getIncomingReferences } from "./model-helpers";
import {
	ModelRelationForm,
	type RelationFormInitial,
} from "./model-relation-form";
import { ModelRelationsTable } from "./model-relations-table";

type MutationResult =
	| { success: true }
	| {
			success: false;
			issues: ReadonlyArray<{ code: string; message: string }>;
	  };

export function ModelDetail({
	model,
	allModels,
	warnings,
	attributeTypes,
	relationTypes,
	onDeleteActions,
	onDeleted,
}: {
	model: LoadedModel;
	allModels: readonly LoadedModel[];
	warnings: readonly StudioModelWarning[];
	attributeTypes: readonly CoreAttributeType[];
	relationTypes: readonly CoreRelationType[];
	onDeleteActions: readonly RelationOnDeleteAction[];
	onDeleted: (name: string) => void;
}) {
	const router = useRouter();
	const toast = useToast();
	const saveDescriptionFn = useServerFn(saveModelDescription);
	const saveAttributeFn = useServerFn(saveModelAttribute);
	const deleteAttributeFn = useServerFn(deleteModelAttribute);
	const saveRelationFn = useServerFn(saveModelRelation);
	const deleteRelationFn = useServerFn(deleteModelRelation);
	const deleteModelFn = useServerFn(deleteWorkspaceModel);

	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const [modalError, setModalError] = useState<string>();
	const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

	const [descEditor, setDescEditor] = useState<{
		draft: string;
		revision: string;
	}>();
	const [attrEditor, setAttrEditor] = useState<{
		initial: AttributeFormInitial;
		revision: string;
	}>();
	const [relEditor, setRelEditor] = useState<{
		initial: RelationFormInitial;
		revision: string;
	}>();

	const attributes = Object.entries(model.config.attributes);
	const relations = Object.entries(model.config.relations ?? {});
	const existingModelNames = new Set(allModels.map((item) => item.name));
	const incomingRefs = getIncomingReferences(allModels, model.name);
	const modelWarnings = warnings.filter(
		(warning) => warning.modelName === model.name,
	);

	const needsReload =
		stale ||
		(descEditor !== undefined && descEditor.revision !== model.revision) ||
		(attrEditor !== undefined && attrEditor.revision !== model.revision) ||
		(relEditor !== undefined && relEditor.revision !== model.revision);

	async function reload() {
		setBusy(true);
		setModalError(undefined);
		try {
			await router.invalidate({ sync: true });
			setStale(false);
			setDescEditor(undefined);
			setAttrEditor(undefined);
			setRelEditor(undefined);
		} catch {
			toast.error("Could not reload models.");
		} finally {
			setBusy(false);
		}
	}

	async function runMutation(
		action: () => Promise<MutationResult>,
		successText: string,
		fallbackError: string,
		options?: { surfaceInModal?: boolean },
	): Promise<boolean> {
		setBusy(true);
		setModalError(undefined);

		try {
			const result = await action();
			if (!result.success) {
				const isStale = result.issues.some(
					({ code }) => code === "MODEL_CHANGED",
				);
				setStale(isStale);
				const message = result.issues.map(({ message }) => message).join(" ");
				if (options?.surfaceInModal) {
					setModalError(message);
				} else {
					toast.error(message);
				}
				return false;
			}
			await router.invalidate({ sync: true });
			setStale(false);
			toast.success(successText);
			return true;
		} catch {
			if (options?.surfaceInModal) {
				setModalError(fallbackError);
			} else {
				toast.error(fallbackError);
			}
			return false;
		} finally {
			setBusy(false);
		}
	}

	async function handleSaveDescription(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!descEditor || busy || needsReload) return;
		const ok = await runMutation(
			() =>
				saveDescriptionFn({
					data: {
						name: model.name,
						description: descEditor.draft,
						revision: descEditor.revision,
					},
				}),
			`Updated "${model.name}" description.`,
			"Could not save description.",
		);
		if (ok) setDescEditor(undefined);
	}

	async function handleSaveAttribute(
		attributeName: string,
		attribute: StudioAttributeInput,
	) {
		if (!attrEditor || busy || needsReload) return;
		if (
			attrEditor.initial.mode === "add" &&
			Object.hasOwn(model.config.attributes, attributeName)
		) {
			setModalError(
				`Attribute "${attributeName}" already exists on "${model.name}".`,
			);
			return;
		}
		if (
			model.config.relations &&
			Object.hasOwn(model.config.relations, attributeName)
		) {
			setModalError(
				`Name "${attributeName}" is already used by a relation on "${model.name}".`,
			);
			return;
		}

		const ok = await runMutation(
			() =>
				saveAttributeFn({
					data: {
						name: model.name,
						attributeName,
						attribute,
						revision: attrEditor.revision,
					},
				}),
			`${attrEditor.initial.mode === "add" ? "Added" : "Updated"} attribute "${attributeName}".`,
			"Could not save attribute.",
			{ surfaceInModal: true },
		);
		if (ok) setAttrEditor(undefined);
	}

	async function handleRemoveAttribute(attributeName: string) {
		if (busy) return;
		await runMutation(
			() =>
				deleteAttributeFn({
					data: {
						name: model.name,
						attributeName,
						revision: model.revision,
					},
				}),
			`Removed attribute "${attributeName}".`,
			"Could not remove attribute.",
		);
	}

	async function handleSaveRelation(
		relationName: string,
		relation: StudioRelationInput,
	) {
		if (!relEditor || busy || needsReload) return;
		if (
			relEditor.initial.mode === "add" &&
			model.config.relations &&
			Object.hasOwn(model.config.relations, relationName)
		) {
			setModalError(
				`Relation "${relationName}" already exists on "${model.name}".`,
			);
			return;
		}
		if (Object.hasOwn(model.config.attributes, relationName)) {
			setModalError(
				`Name "${relationName}" is already used by an attribute on "${model.name}".`,
			);
			return;
		}

		const ok = await runMutation(
			() =>
				saveRelationFn({
					data: {
						name: model.name,
						relationName,
						relation,
						revision: relEditor.revision,
					},
				}),
			`${relEditor.initial.mode === "add" ? "Added" : "Updated"} relation "${relationName}".`,
			"Could not save relation.",
			{ surfaceInModal: true },
		);
		if (ok) setRelEditor(undefined);
	}

	async function handleRemoveRelation(relationName: string) {
		if (busy) return;
		await runMutation(
			() =>
				deleteRelationFn({
					data: {
						name: model.name,
						relationName,
						revision: model.revision,
					},
				}),
			`Removed relation "${relationName}".`,
			"Could not remove relation.",
		);
	}

	async function handleDeleteEntity() {
		if (busy) return;
		const ok = await runMutation(
			() =>
				deleteModelFn({
					data: {
						name: model.name,
						revision: model.revision,
					},
				}),
			`Deleted model "${model.name}".`,
			"Could not delete the model.",
		);
		if (ok) {
			setDeleteDialogOpen(false);
			onDeleted(model.name);
		}
	}

	function openAttributeEditor(initial: AttributeFormInitial) {
		setModalError(undefined);
		setStale(false);
		setDescEditor(undefined);
		setRelEditor(undefined);
		setAttrEditor({ initial, revision: model.revision });
	}

	function openRelationEditor(initial: RelationFormInitial) {
		setModalError(undefined);
		setStale(false);
		setDescEditor(undefined);
		setAttrEditor(undefined);
		setRelEditor({ initial, revision: model.revision });
	}

	return (
		<div className="space-y-8">
			<header className="space-y-3 border-b pb-6">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="min-w-0 space-y-1.5">
						<nav
							aria-label="Breadcrumb"
							className="flex items-center gap-1 text-xs font-medium text-muted-foreground"
						>
							<Link
								to="/models"
								search={{}}
								className="tracking-wider uppercase transition-colors hover:text-foreground"
							>
								Models
							</Link>
							<ChevronRight className="size-3 opacity-60" aria-hidden="true" />
							<span className="font-mono text-foreground/80">{model.name}</span>
						</nav>

						<div className="flex flex-wrap items-center gap-2.5">
							<span className="grid size-8 shrink-0 place-items-center rounded-lg border border-brand/25 bg-brand/10 text-brand">
								<Table2 className="size-4" aria-hidden="true" />
							</span>
							<h1 className="font-mono text-2xl font-semibold tracking-tight sm:text-3xl">
								{model.name}
							</h1>
							<Tooltip>
								<TooltipTrigger asChild>
									<span className="inline-flex cursor-default items-center gap-1 rounded-md border border-border/70 bg-surface px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
										<FileCode2 className="size-3" aria-hidden="true" />
										firewake/models/{model.name}.yaml
									</span>
								</TooltipTrigger>
								<TooltipContent side="bottom">
									Schema v{model.config.schemaVersion}
								</TooltipContent>
							</Tooltip>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={busy}
							onClick={() => openRelationEditor({ mode: "add", name: "" })}
						>
							<Plus aria-hidden="true" />
							Add relation
						</Button>
						<Button
							type="button"
							size="sm"
							disabled={busy}
							onClick={() => openAttributeEditor({ mode: "add", name: "" })}
						>
							<Plus aria-hidden="true" />
							Add attribute
						</Button>
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									disabled={busy}
									aria-label={`Delete ${model.name}`}
									onClick={() => setDeleteDialogOpen(true)}
									className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
								>
									<Trash2 className="size-4" aria-hidden="true" />
								</Button>
							</TooltipTrigger>
							<TooltipContent side="bottom">Delete entity</TooltipContent>
						</Tooltip>
					</div>
				</div>

				<div className="max-w-2xl">
					{descEditor ? (
						<form
							className="flex flex-wrap items-center gap-2"
							onSubmit={(event) => void handleSaveDescription(event)}
						>
							<Input
								aria-label="Entity description"
								value={descEditor.draft}
								placeholder="Add a description…"
								onChange={(event) =>
									setDescEditor({
										...descEditor,
										draft: event.currentTarget.value,
									})
								}
								onKeyDown={(event) => {
									if (event.key === "Escape") {
										setDescEditor(undefined);
										setStale(false);
									}
								}}
								disabled={busy || needsReload}
								autoFocus
								className="min-w-64 flex-1"
							/>
							{needsReload ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={busy}
									onClick={() => void reload()}
								>
									<RotateCw aria-hidden="true" />
									Reload
								</Button>
							) : (
								<Button type="submit" size="sm" disabled={busy}>
									{busy ? "Saving…" : "Save"}
								</Button>
							)}
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busy}
								onClick={() => {
									setDescEditor(undefined);
									setStale(false);
								}}
							>
								Cancel
							</Button>
						</form>
					) : (
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								setAttrEditor(undefined);
								setRelEditor(undefined);
								setDescEditor({
									draft: model.config.description ?? "",
									revision: model.revision,
								});
							}}
							className="group inline-flex max-w-full items-center gap-2 rounded-md py-0.5 pr-2 text-left text-sm transition-colors hover:bg-muted/60"
						>
							<span
								className={
									model.config.description
										? "text-muted-foreground wrap-anywhere"
										: "text-muted-foreground/60 italic"
								}
							>
								{model.config.description ?? "Add a description…"}
							</span>
							<Pencil
								className="size-3 shrink-0 text-muted-foreground/50 transition-opacity group-hover:text-foreground"
								aria-hidden="true"
							/>
						</button>
					)}
				</div>
			</header>

			{needsReload && !attrEditor && !relEditor && !descEditor && (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface/60 px-4 py-3 text-sm">
					<span className="text-muted-foreground">
						This model changed on disk. Reload before making further edits.
					</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={() => void reload()}
					>
						<RotateCw aria-hidden="true" />
						Reload
					</Button>
				</div>
			)}

			<ModelAttributesTable
				attributes={attributes}
				busy={busy}
				onAdd={() => openAttributeEditor({ mode: "add", name: "" })}
				onEdit={(name, attribute) =>
					openAttributeEditor({ mode: "edit", name, attribute })
				}
				onRemove={(name) => void handleRemoveAttribute(name)}
			/>

			<ModelRelationsTable
				relations={relations}
				existingModelNames={existingModelNames}
				modelWarnings={modelWarnings}
				busy={busy}
				onAdd={() => openRelationEditor({ mode: "add", name: "" })}
				onEdit={(name, relation) =>
					openRelationEditor({ mode: "edit", name, relation })
				}
				onRemove={(name) => void handleRemoveRelation(name)}
			/>

			<Dialog
				open={attrEditor !== undefined}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setAttrEditor(undefined);
						setModalError(undefined);
						setStale(false);
					}
				}}
			>
				<DialogContent className="sm:max-w-xl">
					{attrEditor && (
						<>
							<DialogHeader>
								<DialogTitle>
									{attrEditor.initial.mode === "add"
										? `Add attribute to ${model.name}`
										: `Edit attribute "${attrEditor.initial.name}"`}
								</DialogTitle>
							</DialogHeader>

							{modalError && (
								<Alert variant={needsReload ? "default" : "destructive"}>
									<CircleAlert aria-hidden="true" />
									<AlertDescription className="wrap-anywhere">
										{modalError}
									</AlertDescription>
								</Alert>
							)}
							{needsReload && (
								<div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() => void reload()}
									>
										<RotateCw aria-hidden="true" />
										Reload models
									</Button>
								</div>
							)}

							<ModelAttributeForm
								key={`${attrEditor.initial.mode}:${attrEditor.initial.name}`}
								initial={attrEditor.initial}
								attributeTypes={attributeTypes}
								disabled={busy || needsReload}
								busy={busy}
								onSubmit={(attributeName, attribute) =>
									void handleSaveAttribute(attributeName, attribute)
								}
								onCancel={() => {
									setAttrEditor(undefined);
									setModalError(undefined);
									setStale(false);
								}}
							/>
						</>
					)}
				</DialogContent>
			</Dialog>

			<Dialog
				open={relEditor !== undefined}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setRelEditor(undefined);
						setModalError(undefined);
						setStale(false);
					}
				}}
			>
				<DialogContent className="sm:max-w-xl">
					{relEditor && (
						<>
							<DialogHeader>
								<DialogTitle>
									{relEditor.initial.mode === "add"
										? `Add relation to ${model.name}`
										: `Edit relation "${relEditor.initial.name}"`}
								</DialogTitle>
							</DialogHeader>

							{modalError && (
								<Alert variant={needsReload ? "default" : "destructive"}>
									<CircleAlert aria-hidden="true" />
									<AlertDescription className="wrap-anywhere">
										{modalError}
									</AlertDescription>
								</Alert>
							)}
							{needsReload && (
								<div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={busy}
										onClick={() => void reload()}
									>
										<RotateCw aria-hidden="true" />
										Reload models
									</Button>
								</div>
							)}

							<ModelRelationForm
								key={`${relEditor.initial.mode}:${relEditor.initial.name}`}
								sourceModelName={model.name}
								allModels={allModels}
								initial={relEditor.initial}
								relationTypes={relationTypes}
								onDeleteActions={onDeleteActions}
								disabled={busy || needsReload}
								busy={busy}
								onSubmit={(relationName, relation) =>
									void handleSaveRelation(relationName, relation)
								}
								onCancel={() => {
									setRelEditor(undefined);
									setModalError(undefined);
									setStale(false);
								}}
							/>
						</>
					)}
				</DialogContent>
			</Dialog>

			<DeleteModelDialog
				modelName={model.name}
				incomingRefs={incomingRefs}
				busy={busy}
				open={deleteDialogOpen}
				onOpenChange={setDeleteDialogOpen}
				onConfirm={() => void handleDeleteEntity()}
			/>
		</div>
	);
}
