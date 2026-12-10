import type { CoreAttributeType, LoadedModel } from "@firewake/core";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CircleAlert, Pencil, Plus, RotateCw, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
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
import {
	deleteModelAttribute,
	deleteWorkspaceModel,
	type StudioAttributeInput,
	saveModelAttribute,
	saveModelDescription,
} from "@/models.functions";
import {
	type AttributeFormInitial,
	ModelAttributeForm,
} from "./model-attribute-form";

type MutationResult =
	| { success: true }
	| {
			success: false;
			issues: ReadonlyArray<{ code: string; message: string }>;
	  };

export function ModelDetail({
	model,
	attributeTypes,
	onStatus,
	onDeleted,
}: {
	model: LoadedModel;
	attributeTypes: readonly CoreAttributeType[];
	onStatus: (message: string | undefined) => void;
	onDeleted: (name: string) => void;
}) {
	const router = useRouter();
	const saveDescriptionFn = useServerFn(saveModelDescription);
	const saveAttributeFn = useServerFn(saveModelAttribute);
	const deleteAttributeFn = useServerFn(deleteModelAttribute);
	const deleteModelFn = useServerFn(deleteWorkspaceModel);

	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);
	const [error, setError] = useState<string>();
	const [confirmDelete, setConfirmDelete] = useState(false);

	const [descEditor, setDescEditor] = useState<{
		draft: string;
		revision: string;
	}>();
	const [attrEditor, setAttrEditor] = useState<{
		initial: AttributeFormInitial;
		revision: string;
	}>();

	const attributes = Object.entries(model.config.attributes);
	const needsReload =
		stale ||
		(descEditor !== undefined && descEditor.revision !== model.revision) ||
		(attrEditor !== undefined && attrEditor.revision !== model.revision);

	async function reload() {
		setBusy(true);
		setError(undefined);
		try {
			await router.invalidate({ sync: true });
			setStale(false);
			setDescEditor(undefined);
			setAttrEditor(undefined);
		} catch {
			setError("Could not reload models.");
		} finally {
			setBusy(false);
		}
	}

	async function runMutation(
		action: () => Promise<MutationResult>,
		successText: string,
		fallbackError: string,
	): Promise<boolean> {
		setBusy(true);
		setError(undefined);
		onStatus(undefined);

		try {
			const result = await action();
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
			setError(fallbackError);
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
			setError(
				`Attribute "${attributeName}" already exists on "${model.name}".`,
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
		if (ok) onDeleted(model.name);
	}

	const errorBanner = (
		<>
			{error && (
				<Alert variant={needsReload ? "default" : "destructive"}>
					<CircleAlert aria-hidden="true" />
					<AlertDescription className="wrap-anywhere">{error}</AlertDescription>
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
		</>
	);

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
							onSubmit={(event) => void handleSaveDescription(event)}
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
									onClick={() => {
										setDescEditor(undefined);
										setError(undefined);
										setStale(false);
									}}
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
								onClick={() => {
									setError(undefined);
									setAttrEditor(undefined);
									setDescEditor({
										draft: model.config.description ?? "",
										revision: model.revision,
									});
								}}
							>
								<Pencil aria-hidden="true" />
								Edit
							</Button>
						</div>
					)}

					{!attrEditor && errorBanner}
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
						onClick={() => {
							setError(undefined);
							setStale(false);
							setDescEditor(undefined);
							setAttrEditor({
								initial: { mode: "add", name: "" },
								revision: model.revision,
							});
						}}
					>
						<Plus aria-hidden="true" />
						Add attribute
					</Button>
				</CardHeader>
				<CardContent className="space-y-5">
					{attrEditor && (
						<>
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
									setError(undefined);
									setStale(false);
								}}
							/>
							{errorBanner}
						</>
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
												{attr.type !== "json" && attr.default !== undefined && (
													<p>
														Default: <code>{String(attr.default)}</code>
													</p>
												)}
												{attr.description && <p>{attr.description}</p>}
												{attr.type !== "enum" &&
													(attr.type === "json" ||
														attr.default === undefined) &&
													!attr.description && <span>—</span>}
											</td>
											<td className="py-3 text-right align-top">
												<div className="inline-flex gap-1">
													<Button
														type="button"
														variant="ghost"
														size="sm"
														disabled={busy}
														onClick={() => {
															setError(undefined);
															setStale(false);
															setDescEditor(undefined);
															setAttrEditor({
																initial: {
																	mode: "edit",
																	name: attrName,
																	attribute: attr,
																},
																revision: model.revision,
															});
														}}
														aria-label={`Edit ${attrName}`}
													>
														<Pencil className="size-3.5" aria-hidden="true" />
													</Button>
													<Button
														type="button"
														variant="ghost"
														size="sm"
														disabled={busy}
														onClick={() => void handleRemoveAttribute(attrName)}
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
