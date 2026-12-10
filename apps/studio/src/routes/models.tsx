import type {
	CoreAttributeType,
	LoadedModel,
	ModelAttribute,
	ModelPatchOperation,
} from "@firewake/core";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	CircleAlert,
	Database,
	Pencil,
	Plus,
	RotateCw,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
	createWorkspaceModel,
	deleteWorkspaceModel,
	getModels,
	updateWorkspaceModel,
} from "@/models.functions";
import { Route as RootRoute } from "./__root";

const ATTRIBUTE_TYPES: readonly CoreAttributeType[] = [
	"string",
	"number",
	"boolean",
	"date",
	"enum",
	"json",
];

interface AttributeDraft {
	mode: "add" | "edit";
	name: string;
	type: CoreAttributeType;
	required: boolean;
	unique: boolean;
	description: string;
	defaultValue: string;
	enumValues: string;
	revision: string;
}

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
				<ModelsIssues issues={modelsResult.issues} />
			) : (
				<ModelsManager models={modelsResult.models} />
			)}
		</div>
	);
}

function ModelsIssues({
	issues,
}: {
	issues: ReadonlyArray<{ message: string; filePath?: string }>;
}) {
	const router = useRouter();
	const [loading, setLoading] = useState(false);

	async function reload() {
		setLoading(true);
		try {
			await router.invalidate({ sync: true });
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="space-y-4">
			<Alert variant="destructive">
				<CircleAlert aria-hidden="true" />
				<AlertTitle>Model validation failed</AlertTitle>
				<AlertDescription className="min-w-0 wrap-anywhere">
					<ul className="list-disc space-y-1 pl-4">
						{issues.map((issue) => {
							const text = issue.filePath
								? `${issue.filePath}: ${issue.message}`
								: issue.message;
							return <li key={text}>{text}</li>;
						})}
					</ul>
					<p>Fix the model YAML file locally and reload.</p>
				</AlertDescription>
			</Alert>
			<Button
				variant="outline"
				disabled={loading}
				onClick={() => void reload()}
			>
				<RotateCw aria-hidden="true" />
				{loading ? "Reloading…" : "Reload models"}
			</Button>
		</div>
	);
}

function ModelsManager({ models }: { models: readonly LoadedModel[] }) {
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

function buildAttributeObject(draft: AttributeDraft):
	| {
			ok: true;
			attribute: ModelAttribute;
	  }
	| {
			ok: false;
			error: string;
	  } {
	const trimmedDesc = draft.description.trim();
	const base: {
		required?: boolean;
		unique?: boolean;
		description?: string;
		default?: string | number | boolean;
	} = {};

	if (draft.required) base.required = true;
	if (draft.unique) base.unique = true;
	if (trimmedDesc.length > 0) base.description = trimmedDesc;

	const rawDefault = draft.defaultValue.trim();
	if (rawDefault.length > 0) {
		if (draft.type === "number") {
			const parsed = Number(rawDefault);
			if (!Number.isFinite(parsed)) {
				return { ok: false, error: "Default value must be a valid number." };
			}
			base.default = parsed;
		} else if (draft.type === "boolean") {
			if (rawDefault === "true") base.default = true;
			else if (rawDefault === "false") base.default = false;
			else {
				return {
					ok: false,
					error: 'Boolean default must be "true" or "false".',
				};
			}
		} else {
			base.default = rawDefault;
		}
	}

	if (draft.type === "enum") {
		const values = draft.enumValues
			.split(",")
			.map((value) => value.trim())
			.filter((value) => value.length > 0);
		if (values.length === 0) {
			return {
				ok: false,
				error: "Enum attributes require at least one comma-separated value.",
			};
		}
		return {
			ok: true,
			attribute: {
				type: "enum",
				values,
				...base,
			},
		};
	}

	return {
		ok: true,
		attribute: {
			type: draft.type,
			...base,
		},
	};
}

function ModelDetail({
	model,
	onStatus,
	onDeleted,
}: {
	model: LoadedModel;
	onStatus: (message: string | undefined) => void;
	onDeleted: (name: string) => void;
}) {
	const router = useRouter();
	const updateFn = useServerFn(updateWorkspaceModel);
	const deleteFn = useServerFn(deleteWorkspaceModel);

	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const [error, setError] = useState<string>();
	const [confirmDelete, setConfirmDelete] = useState(false);

	const [descEditor, setDescEditor] = useState<{
		draft: string;
		revision: string;
	}>();
	const [attrDraft, setAttrDraft] = useState<AttributeDraft>();

	const attributes = Object.entries(model.config.attributes);
	const needsReload =
		stale ||
		(descEditor !== undefined && descEditor.revision !== model.revision) ||
		(attrDraft !== undefined && attrDraft.revision !== model.revision);

	async function reload() {
		setBusy(true);
		setError(undefined);
		try {
			await router.invalidate({ sync: true });
			setStale(false);
			setDescEditor(undefined);
			setAttrDraft(undefined);
		} catch {
			setError("Could not reload models.");
		} finally {
			setBusy(false);
		}
	}

	async function applyModelPatch(
		patch: ModelPatchOperation[],
		revision: string,
		successText: string,
	): Promise<boolean> {
		setBusy(true);
		setError(undefined);
		onStatus(undefined);

		try {
			const result = await updateFn({
				data: {
					name: model.name,
					revision,
					patch,
				},
			});
			if (!result.success) {
				setStale(result.issues.some(({ code }) => code === "MODEL_CHANGED"));
				setError(result.issues.map(({ message }) => message).join(" "));
				return false;
			}
			await router.invalidate({ sync: true });
			setStale(false);
			onStatus(successText);
			return true;
		} catch {
			setError("Could not save model changes.");
			return false;
		} finally {
			setBusy(false);
		}
	}

	async function saveDescription(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!descEditor || busy || needsReload) return;
		const trimmed = descEditor.draft.trim();
		const patch: ModelPatchOperation[] =
			trimmed.length > 0
				? [{ path: ["description"], value: trimmed }]
				: [{ path: ["description"], delete: true }];
		const ok = await applyModelPatch(
			patch,
			descEditor.revision,
			`Updated "${model.name}" description.`,
		);
		if (ok) setDescEditor(undefined);
	}

	function startAddAttribute() {
		setError(undefined);
		setStale(false);
		setAttrDraft({
			mode: "add",
			name: "",
			type: "string",
			required: false,
			unique: false,
			description: "",
			defaultValue: "",
			enumValues: "",
			revision: model.revision,
		});
	}

	function startEditAttribute(name: string, attr: ModelAttribute) {
		setError(undefined);
		setStale(false);
		setAttrDraft({
			mode: "edit",
			name,
			type: attr.type,
			required: Boolean(attr.required),
			unique: Boolean(attr.unique),
			description: attr.description ?? "",
			defaultValue: attr.default !== undefined ? String(attr.default) : "",
			enumValues: attr.type === "enum" ? attr.values.join(", ") : "",
			revision: model.revision,
		});
	}

	async function saveAttribute(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!attrDraft || busy || needsReload) return;
		const attrName = attrDraft.name.trim();
		if (!attrName) {
			setError("Attribute name must not be empty.");
			return;
		}
		if (
			attrDraft.mode === "add" &&
			Object.hasOwn(model.config.attributes, attrName)
		) {
			setError(`Attribute "${attrName}" already exists on "${model.name}".`);
			return;
		}

		const built = buildAttributeObject(attrDraft);
		if (!built.ok) {
			setError(built.error);
			return;
		}

		const ok = await applyModelPatch(
			[{ path: ["attributes", attrName], value: built.attribute }],
			attrDraft.revision,
			`${attrDraft.mode === "add" ? "Added" : "Updated"} attribute "${attrName}".`,
		);
		if (ok) setAttrDraft(undefined);
	}

	async function removeAttribute(attrName: string) {
		if (busy) return;
		await applyModelPatch(
			[{ path: ["attributes", attrName], delete: true }],
			model.revision,
			`Removed attribute "${attrName}".`,
		);
	}

	async function handleDeleteEntity() {
		if (busy) return;
		setBusy(true);
		setError(undefined);
		onStatus(undefined);

		try {
			const result = await deleteFn({
				data: {
					name: model.name,
					revision: model.revision,
				},
			});
			if (!result.success) {
				setStale(result.issues.some(({ code }) => code === "MODEL_CHANGED"));
				setError(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			onDeleted(model.name);
			onStatus(`Deleted model "${model.name}".`);
			await router.invalidate({ sync: true });
		} catch {
			setError("Could not delete the model.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<CardTitle>{model.name}</CardTitle>
							<Badge variant="secondary">v{model.config.schemaVersion}</Badge>
						</div>
						<CardDescription>
							<code>firewake/models/{model.name}.yaml</code>
						</CardDescription>
					</div>
					{confirmDelete ? (
						<div className="flex flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="destructive"
								size="sm"
								disabled={busy}
								onClick={() => void handleDeleteEntity()}
							>
								{busy ? "Deleting…" : "Confirm delete"}
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busy}
								onClick={() => setConfirmDelete(false)}
							>
								Cancel
							</Button>
						</div>
					) : (
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={busy}
							onClick={() => setConfirmDelete(true)}
						>
							<Trash2 aria-hidden="true" />
							Delete entity
						</Button>
					)}
				</CardHeader>
				<CardContent className="space-y-5">
					{descEditor ? (
						<form
							className="space-y-3"
							onSubmit={(event) => void saveDescription(event)}
						>
							<div className="space-y-1.5">
								<Label htmlFor="entity-description">Description</Label>
								<Input
									id="entity-description"
									value={descEditor.draft}
									placeholder="Optional entity description"
									onChange={(event) =>
										setDescEditor({
											...descEditor,
											draft: event.currentTarget.value,
										})
									}
									disabled={busy || needsReload}
								/>
							</div>
							<div className="flex flex-wrap gap-2">
								<Button type="submit" size="sm" disabled={busy || needsReload}>
									{busy ? "Saving…" : "Save description"}
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={busy}
									onClick={() => setDescEditor(undefined)}
								>
									Cancel
								</Button>
							</div>
						</form>
					) : (
						<div className="flex items-start justify-between gap-4">
							<dl className="min-w-0">
								<dt className="text-sm text-muted-foreground">Description</dt>
								<dd className="mt-1 text-sm wrap-anywhere">
									{model.config.description ?? (
										<span className="text-muted-foreground">None</span>
									)}
								</dd>
							</dl>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={busy}
								onClick={() =>
									setDescEditor({
										draft: model.config.description ?? "",
										revision: model.revision,
									})
								}
							>
								<Pencil aria-hidden="true" />
								Edit
							</Button>
						</div>
					)}

					{error && (
						<Alert variant={needsReload ? "default" : "destructive"}>
							<CircleAlert aria-hidden="true" />
							<AlertDescription className="wrap-anywhere">
								{error}
							</AlertDescription>
						</Alert>
					)}

					{needsReload && (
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
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
					<div>
						<CardTitle>Attributes</CardTitle>
						<CardDescription>
							Fields declared on <code>{model.name}</code>.
						</CardDescription>
					</div>
					<Button
						type="button"
						size="sm"
						disabled={busy}
						onClick={startAddAttribute}
					>
						<Plus aria-hidden="true" />
						Add attribute
					</Button>
				</CardHeader>
				<CardContent className="space-y-5">
					{attrDraft && (
						<form
							className="space-y-4 rounded-lg border bg-muted/30 p-4"
							onSubmit={(event) => void saveAttribute(event)}
						>
							<div className="flex items-center justify-between gap-2">
								<h3 className="text-sm font-medium">
									{attrDraft.mode === "add"
										? "New attribute"
										: `Edit attribute "${attrDraft.name}"`}
								</h3>
							</div>

							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="attr-name">Name</Label>
									<Input
										id="attr-name"
										placeholder="title"
										value={attrDraft.name}
										onChange={(event) =>
											setAttrDraft({
												...attrDraft,
												name: event.currentTarget.value,
											})
										}
										disabled={busy || attrDraft.mode === "edit" || needsReload}
										required
									/>
								</div>

								<div className="space-y-1.5">
									<Label htmlFor="attr-type">Type</Label>
									<select
										id="attr-type"
										value={attrDraft.type}
										onChange={(event) =>
											setAttrDraft({
												...attrDraft,
												type: event.currentTarget.value as CoreAttributeType,
												defaultValue: "",
											})
										}
										disabled={busy || needsReload}
										className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
									>
										{ATTRIBUTE_TYPES.map((type) => (
											<option key={type} value={type}>
												{type}
											</option>
										))}
									</select>
								</div>

								{attrDraft.type === "enum" && (
									<div className="space-y-1.5 sm:col-span-2">
										<Label htmlFor="attr-values">
											Enum values (comma-separated)
										</Label>
										<Input
											id="attr-values"
											placeholder="draft, published, archived"
											value={attrDraft.enumValues}
											onChange={(event) =>
												setAttrDraft({
													...attrDraft,
													enumValues: event.currentTarget.value,
												})
											}
											disabled={busy || needsReload}
											required
										/>
									</div>
								)}

								<div className="space-y-1.5">
									<Label htmlFor="attr-default">Default (optional)</Label>
									{attrDraft.type === "boolean" ? (
										<select
											id="attr-default"
											value={attrDraft.defaultValue}
											onChange={(event) =>
												setAttrDraft({
													...attrDraft,
													defaultValue: event.currentTarget.value,
												})
											}
											disabled={busy || needsReload}
											className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
										>
											<option value="">None</option>
											<option value="true">true</option>
											<option value="false">false</option>
										</select>
									) : (
										<Input
											id="attr-default"
											placeholder={
												attrDraft.type === "number" ? "0" : "Optional default"
											}
											value={attrDraft.defaultValue}
											onChange={(event) =>
												setAttrDraft({
													...attrDraft,
													defaultValue: event.currentTarget.value,
												})
											}
											disabled={busy || needsReload}
										/>
									)}
								</div>

								<div className="space-y-1.5">
									<Label htmlFor="attr-description">
										Description (optional)
									</Label>
									<Input
										id="attr-description"
										placeholder="What this attribute stores"
										value={attrDraft.description}
										onChange={(event) =>
											setAttrDraft({
												...attrDraft,
												description: event.currentTarget.value,
											})
										}
										disabled={busy || needsReload}
									/>
								</div>
							</div>

							<div className="flex flex-wrap gap-6 text-sm">
								<label className="inline-flex items-center gap-2">
									<input
										type="checkbox"
										checked={attrDraft.required}
										onChange={(event) =>
											setAttrDraft({
												...attrDraft,
												required: event.currentTarget.checked,
											})
										}
										disabled={busy || needsReload}
									/>
									Required
								</label>
								<label className="inline-flex items-center gap-2">
									<input
										type="checkbox"
										checked={attrDraft.unique}
										onChange={(event) =>
											setAttrDraft({
												...attrDraft,
												unique: event.currentTarget.checked,
											})
										}
										disabled={busy || needsReload}
									/>
									Unique
								</label>
							</div>

							<div className="flex flex-wrap gap-2">
								<Button type="submit" size="sm" disabled={busy || needsReload}>
									{busy
										? "Saving…"
										: attrDraft.mode === "add"
											? "Add attribute"
											: "Save attribute"}
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={busy}
									onClick={() => setAttrDraft(undefined)}
								>
									Cancel
								</Button>
							</div>
						</form>
					)}

					{attributes.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							No attributes defined yet.
						</p>
					) : (
						<div className="overflow-x-auto">
							<table className="w-full text-left text-sm">
								<thead className="border-b text-xs text-muted-foreground uppercase">
									<tr>
										<th className="py-2 pr-4 font-medium">Name</th>
										<th className="py-2 pr-4 font-medium">Type</th>
										<th className="py-2 pr-4 font-medium">Constraints</th>
										<th className="py-2 pr-4 font-medium">Details</th>
										<th className="py-2 text-right font-medium">Actions</th>
									</tr>
								</thead>
								<tbody className="divide-y">
									{attributes.map(([attrName, attr]) => (
										<tr key={attrName}>
											<td className="py-3 pr-4 align-top font-mono text-xs font-medium">
												{attrName}
											</td>
											<td className="py-3 pr-4 align-top">
												<Badge variant="outline">{attr.type}</Badge>
											</td>
											<td className="py-3 pr-4 align-top">
												<div className="flex flex-wrap gap-1">
													{attr.required && (
														<Badge variant="secondary">required</Badge>
													)}
													{attr.unique && (
														<Badge variant="secondary">unique</Badge>
													)}
													{!attr.required && !attr.unique && (
														<span className="text-muted-foreground">—</span>
													)}
												</div>
											</td>
											<td className="space-y-1 py-3 pr-4 align-top text-xs text-muted-foreground">
												{attr.type === "enum" && (
													<p>
														Values: <code>{attr.values.join(", ")}</code>
													</p>
												)}
												{attr.default !== undefined && (
													<p>
														Default: <code>{String(attr.default)}</code>
													</p>
												)}
												{attr.description && <p>{attr.description}</p>}
												{attr.type !== "enum" &&
													attr.default === undefined &&
													!attr.description && <span>—</span>}
											</td>
											<td className="py-3 text-right align-top">
												<div className="inline-flex gap-1">
													<Button
														type="button"
														variant="ghost"
														size="sm"
														disabled={busy}
														onClick={() => startEditAttribute(attrName, attr)}
														aria-label={`Edit ${attrName}`}
													>
														<Pencil className="size-3.5" aria-hidden="true" />
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="sm"
														disabled={busy}
														onClick={() => void removeAttribute(attrName)}
														aria-label={`Remove ${attrName}`}
													>
														<Trash2 className="size-3.5" aria-hidden="true" />
													</Button>
												</div>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
