import type {
	PluginConfigField,
	WorkspacePluginConfigValues,
} from "@firewake/core";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RotateCw, SlidersHorizontal } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { saveWorkspacePluginConfig } from "@/workspace.functions";

export interface PluginConfigSectionProps {
	pluginId: string;
	pluginPackage: string;
	pluginDisplayName: string;
	fields: readonly PluginConfigField[];
	savedValues: Readonly<WorkspacePluginConfigValues> | undefined;
	revision: string;
}

function normalizeSavedValues(
	fields: readonly PluginConfigField[],
	savedValues: Readonly<WorkspacePluginConfigValues> | undefined,
): Record<string, string> {
	const result: Record<string, string> = {};
	for (const field of fields) {
		const raw =
			savedValues !== undefined && Object.hasOwn(savedValues, field.key)
				? savedValues[field.key]
				: undefined;
		result[field.key] = typeof raw === "string" ? raw : "";
	}
	return result;
}

function fieldRequiresInput(field: PluginConfigField): boolean {
	return field.required === true && field.default === undefined;
}

export function PluginConfigSection({
	pluginId,
	pluginPackage,
	pluginDisplayName,
	fields,
	savedValues,
	revision,
}: PluginConfigSectionProps) {
	const router = useRouter();
	const toast = useToast();
	const saveConfig = useServerFn(saveWorkspacePluginConfig);

	const saved = useMemo(
		() => normalizeSavedValues(fields, savedValues),
		[fields, savedValues],
	);

	const [draft, setDraft] = useState<{
		values: Record<string, string>;
		revision: string;
	}>();
	const [busy, setBusy] = useState(false);
	const [stale, setStale] = useState(false);

	// Another Project section (or rename) advanced the shared revision — keep
	// dirty local edits and adopt the new revision so Save still works.
	useEffect(() => {
		setDraft((previous) => {
			if (previous === undefined || previous.revision === revision) {
				return previous;
			}
			return { ...previous, revision };
		});
	}, [revision]);

	const currentValues = draft?.values ?? saved;
	const isDirty =
		draft !== undefined &&
		fields.some((field) => currentValues[field.key] !== saved[field.key]);
	const needsReload = stale;
	const missingRequired = fields.some(
		(field) =>
			fieldRequiresInput(field) &&
			(currentValues[field.key] ?? "").trim() === "",
	);

	function updateField(key: string, value: string) {
		setStale(false);
		setDraft((previous) => ({
			revision: previous?.revision ?? revision,
			values: {
				...(previous?.values ?? saved),
				[key]: value,
			},
		}));
	}

	function resetDraft() {
		setDraft(undefined);
		setStale(false);
	}

	async function reload() {
		setBusy(true);
		try {
			await router.invalidate({ sync: true });
			resetDraft();
		} catch {
			toast.error("Could not reload the configuration.");
		} finally {
			setBusy(false);
		}
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!draft || !isDirty || busy || needsReload || missingRequired) return;

		setBusy(true);
		try {
			const values: Record<string, string> = {};
			for (const field of fields) {
				values[field.key] = draft.values[field.key] ?? "";
			}

			const result = await saveConfig({
				data: {
					pluginId,
					values,
					revision: draft.revision,
				},
			});

			if (!result.success) {
				setStale(
					result.issues.some(({ code }) => code === "WORKSPACE_CHANGED"),
				);
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}

			try {
				await router.invalidate({ sync: true });
			} catch {
				toast.error(
					`${pluginDisplayName} settings saved, but could not refresh the page.`,
				);
				resetDraft();
				return;
			}

			resetDraft();
			toast.success(`${pluginDisplayName} settings saved.`);
		} catch {
			toast.error(`Could not save ${pluginDisplayName} settings.`);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section
			aria-label={`${pluginDisplayName} settings`}
			className="overflow-hidden rounded-xl border bg-card"
		>
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-5 py-4">
				<div className="flex items-center gap-2.5">
					<span className="grid size-6 shrink-0 place-items-center rounded-md border border-brand/25 bg-brand/10 text-brand">
						<SlidersHorizontal className="size-3.5" aria-hidden="true" />
					</span>
					<div>
						<h2 className="text-sm font-semibold text-foreground">
							{pluginDisplayName} settings
						</h2>
						<p className="font-mono text-xs text-muted-foreground">
							{pluginPackage} · plugins.{pluginId}
						</p>
					</div>
				</div>
			</div>

			<form
				onSubmit={(event) => void handleSubmit(event)}
				className="divide-y divide-border/70"
			>
				{fields.map((field) => {
					const inputId = `plugin-${pluginId}-${field.key}`;
					const value = currentValues[field.key] ?? "";
					const placeholder = field.placeholder ?? field.default;
					const required = fieldRequiresInput(field);

					return (
						<div
							key={field.key}
							className="grid gap-3 p-5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start"
						>
							<div className="space-y-1 sm:pt-1">
								<Label htmlFor={inputId} className="text-sm font-medium">
									{field.label}
									{required && (
										<span className="text-destructive" aria-hidden="true">
											*
										</span>
									)}
								</Label>
								{field.description && (
									<p className="text-xs text-muted-foreground">
										{field.description}
									</p>
								)}
							</div>

							<div className="min-w-0">
								{field.type === "text" ? (
									<Textarea
										id={inputId}
										name={field.key}
										value={value}
										placeholder={placeholder}
										required={required}
										readOnly={busy || needsReload}
										rows={3}
										className="max-w-lg"
										onChange={(event) =>
											updateField(field.key, event.currentTarget.value)
										}
									/>
								) : (
									<Input
										id={inputId}
										name={field.key}
										type="text"
										value={value}
										placeholder={placeholder}
										required={required}
										readOnly={busy || needsReload}
										className="max-w-lg"
										onChange={(event) =>
											updateField(field.key, event.currentTarget.value)
										}
									/>
								)}
							</div>
						</div>
					);
				})}

				<div className="flex flex-wrap items-center justify-end gap-2 bg-surface/30 px-5 py-3">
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
						<>
							{isDirty && (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={busy}
									onClick={resetDraft}
								>
									Reset
								</Button>
							)}
							<Button
								type="submit"
								size="sm"
								disabled={busy || !isDirty || missingRequired}
							>
								{busy ? "Saving…" : "Save settings"}
							</Button>
						</>
					)}
				</div>
			</form>
		</section>
	);
}
