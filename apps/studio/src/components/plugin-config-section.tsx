import type {
	PluginConfigField,
	PluginImagePreview,
	WorkspacePluginConfigValues,
} from "@firewake/core";
import {
	DEFAULT_IMAGE_ACCEPT,
	isValidHexColor,
	MAX_PLUGIN_IMAGE_BYTES,
} from "@firewake/core/browser";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	AlertTriangle,
	Image as ImageIcon,
	RotateCw,
	SlidersHorizontal,
	Trash2,
	Upload,
} from "lucide-react";
import {
	type ChangeEvent,
	type FormEvent,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
	clearWorkspacePluginImage,
	saveWorkspacePluginConfig,
	uploadWorkspacePluginImage,
} from "@/workspace.functions";

const FALLBACK_PICKER_HEX = "#000000";

export interface PluginConfigSectionProps {
	pluginId: string;
	pluginPackage: string;
	pluginDisplayName: string;
	fields: readonly PluginConfigField[];
	savedValues: Readonly<WorkspacePluginConfigValues> | undefined;
	imagePreviews?: Readonly<Record<string, PluginImagePreview>> | undefined;
	revision: string;
}

function normalizeSavedValues(
	fields: readonly PluginConfigField[],
	savedValues: Readonly<WorkspacePluginConfigValues> | undefined,
): Record<string, string> {
	const result: Record<string, string> = {};
	for (const field of fields) {
		if (field.type === "image") continue;
		const raw =
			savedValues !== undefined && Object.hasOwn(savedValues, field.key)
				? savedValues[field.key]
				: undefined;
		result[field.key] = typeof raw === "string" ? raw : "";
	}
	return result;
}

function fieldRequiresInput(field: PluginConfigField): boolean {
	if (field.type === "image") {
		return field.required === true && field.defaultAsset === undefined;
	}
	return field.required === true && field.default === undefined;
}

function toPickerHex(value: string, fallback?: string): string {
	const candidate = value.trim() || fallback?.trim() || FALLBACK_PICKER_HEX;
	if (/^#[0-9a-fA-F]{6}$/.test(candidate)) return candidate.toLowerCase();
	if (/^#[0-9a-fA-F]{8}$/.test(candidate)) {
		// Native <input type="color"> only supports #RRGGBB; keep alpha in the text field.
		return candidate.slice(0, 7).toLowerCase();
	}
	const fallbackTrimmed = fallback?.trim() ?? "";
	if (/^#[0-9a-fA-F]{6}/.test(fallbackTrimmed)) {
		return fallbackTrimmed.slice(0, 7).toLowerCase();
	}
	return FALLBACK_PICKER_HEX;
}

function ImageFieldControl({
	inputId,
	field,
	preview,
	savedPath,
	disabled,
	busy,
	onUpload,
	onClear,
}: {
	inputId: string;
	field: PluginConfigField;
	preview: PluginImagePreview | undefined;
	savedPath: string | undefined;
	disabled: boolean;
	busy: boolean;
	onUpload: (file: File) => void;
	onClear: () => void;
}) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const acceptList = field.accept ?? [...DEFAULT_IMAGE_ACCEPT];
	const acceptAttr = acceptList.join(",");
	const hasCustom = savedPath !== undefined && savedPath.trim().length > 0;

	function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = "";
		if (!file) return;
		onUpload(file);
	}

	return (
		<div className="flex max-w-lg flex-col gap-3 sm:flex-row sm:items-center">
			<div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg border bg-surface/80 p-2">
				{preview?.dataUrl ? (
					<img
						src={preview.dataUrl}
						alt={`${field.label} preview`}
						className="max-h-full max-w-full object-contain"
					/>
				) : preview?.source === "missing" ? (
					<AlertTriangle
						className="size-5 text-amber-600 dark:text-amber-400"
						aria-hidden="true"
					/>
				) : (
					<ImageIcon
						className="size-5 text-muted-foreground/60"
						aria-hidden="true"
					/>
				)}
			</div>

			<div className="min-w-0 flex-1 space-y-2">
				<div className="space-y-0.5 text-xs">
					{preview?.source === "custom" ? (
						<p className="flex flex-wrap items-center gap-1.5 text-foreground">
							<span className="rounded bg-brand/15 px-1.5 py-0.5 text-[10px] font-medium text-brand">
								Custom
							</span>
							<span className="truncate font-mono text-[11px]">
								{preview.relativePath}
							</span>
						</p>
					) : preview?.source === "default" ? (
						<p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
							<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
								Default
							</span>
							<span>Plugin default asset</span>
						</p>
					) : preview?.source === "missing" ? (
						<p className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
							Missing file: {preview.relativePath}
						</p>
					) : (
						<p className="text-muted-foreground">No image configured</p>
					)}
					<p className="text-[11px] text-muted-foreground">
						Accepts{" "}
						{acceptList.map((ext) => ext.slice(1).toUpperCase()).join(", ")}
						{field.output ? ` · target ${field.output}` : ""}
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<input
						ref={fileInputRef}
						id={inputId}
						type="file"
						accept={acceptAttr}
						disabled={disabled || busy}
						className="sr-only"
						onChange={handleFileChange}
					/>
					<Button
						type="button"
						variant="outline"
						size="xs"
						disabled={disabled || busy}
						onClick={() => fileInputRef.current?.click()}
					>
						<Upload className="size-3" aria-hidden="true" />
						{busy ? "Uploading…" : hasCustom ? "Replace image" : "Choose image"}
					</Button>
					{hasCustom && (
						<Button
							type="button"
							variant="ghost"
							size="xs"
							disabled={disabled || busy}
							onClick={onClear}
						>
							<Trash2 className="size-3" aria-hidden="true" />
							{field.defaultAsset ? "Use default" : "Remove"}
						</Button>
					)}
				</div>
			</div>
		</div>
	);
}

export function PluginConfigSection({
	pluginId,
	pluginPackage,
	pluginDisplayName,
	fields,
	savedValues,
	imagePreviews,
	revision,
}: PluginConfigSectionProps) {
	const router = useRouter();
	const toast = useToast();
	const saveConfig = useServerFn(saveWorkspacePluginConfig);
	const uploadImage = useServerFn(uploadWorkspacePluginImage);
	const clearImage = useServerFn(clearWorkspacePluginImage);

	const editableFields = useMemo(
		() => fields.filter((field) => field.type !== "image"),
		[fields],
	);

	const saved = useMemo(
		() => normalizeSavedValues(fields, savedValues),
		[fields, savedValues],
	);

	const [draft, setDraft] = useState<{
		values: Record<string, string>;
		revision: string;
	}>();
	const [busy, setBusy] = useState(false);
	const [busyImageKey, setBusyImageKey] = useState<string | null>(null);
	const [stale, setStale] = useState(false);

	// Another Project section (or image upload / rename) advanced the shared revision —
	// keep dirty local text/color edits and adopt the new revision so Save still works.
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
		editableFields.some(
			(field) => currentValues[field.key] !== saved[field.key],
		);
	const needsReload = stale;
	const missingRequired = editableFields.some(
		(field) =>
			fieldRequiresInput(field) &&
			(currentValues[field.key] ?? "").trim() === "",
	);
	const invalidColor = editableFields.some((field) => {
		if (field.type !== "color") return false;
		const trimmed = (currentValues[field.key] ?? "").trim();
		return trimmed.length > 0 && !isValidHexColor(trimmed);
	});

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

	async function handleImageUpload(field: PluginConfigField, file: File) {
		if (busy || busyImageKey !== null || needsReload) return;
		if (file.size > MAX_PLUGIN_IMAGE_BYTES) {
			toast.error(
				`${field.label} exceeds the maximum size of ${MAX_PLUGIN_IMAGE_BYTES / (1024 * 1024)} MB.`,
			);
			return;
		}
		setBusyImageKey(field.key);
		try {
			const formData = new FormData();
			formData.set("pluginId", pluginId);
			formData.set("fieldKey", field.key);
			formData.set("revision", revision);
			formData.set("file", file);
			const result = await uploadImage({ data: formData });
			if (!result.success) {
				setStale(
					result.issues.some(({ code }) => code === "WORKSPACE_CHANGED"),
				);
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await router.invalidate({ sync: true });
			toast.success(
				`${field.label} saved to ${result.assetPath}. Run Generate to update app files.`,
			);
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: `Could not upload ${field.label}.`,
			);
		} finally {
			setBusyImageKey(null);
		}
	}

	async function handleImageClear(field: PluginConfigField) {
		if (busy || busyImageKey !== null || needsReload) return;
		setBusyImageKey(field.key);
		try {
			const result = await clearImage({
				data: {
					pluginId,
					fieldKey: field.key,
					revision,
				},
			});
			if (!result.success) {
				setStale(
					result.issues.some(({ code }) => code === "WORKSPACE_CHANGED"),
				);
				toast.error(result.issues.map(({ message }) => message).join(" "));
				return;
			}
			await router.invalidate({ sync: true });
			toast.success(
				field.defaultAsset
					? `${field.label} reset to plugin default.`
					: `${field.label} removed.`,
			);
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: `Could not clear ${field.label}.`,
			);
		} finally {
			setBusyImageKey(null);
		}
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (
			!draft ||
			!isDirty ||
			busy ||
			busyImageKey !== null ||
			needsReload ||
			missingRequired ||
			invalidColor
		) {
			return;
		}

		setBusy(true);
		try {
			const values: Record<string, string> = {};
			for (const field of editableFields) {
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

					const rawSaved = savedValues?.[field.key];
					const savedStringPath =
						typeof rawSaved === "string" ? rawSaved : undefined;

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
								{field.type === "image" ? (
									<ImageFieldControl
										inputId={inputId}
										field={field}
										preview={imagePreviews?.[field.key]}
										savedPath={savedStringPath}
										disabled={busy || needsReload}
										busy={busyImageKey === field.key}
										onUpload={(file) => void handleImageUpload(field, file)}
										onClear={() => void handleImageClear(field)}
									/>
								) : field.type === "color" ? (
									<div className="space-y-1.5">
										<div className="flex max-w-xs flex-wrap items-center gap-2">
											<input
												type="color"
												aria-label={`${field.label} color picker`}
												value={toPickerHex(value, field.default)}
												disabled={busy || needsReload}
												onChange={(event) =>
													updateField(field.key, event.currentTarget.value)
												}
												className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1 disabled:cursor-not-allowed disabled:opacity-50"
											/>
											<Input
												id={inputId}
												name={field.key}
												type="text"
												value={value}
												placeholder={placeholder ?? field.default ?? "#000000"}
												required={required}
												readOnly={busy || needsReload}
												maxLength={9}
												className="w-32 font-mono text-xs"
												onChange={(event) =>
													updateField(field.key, event.currentTarget.value)
												}
											/>
											{field.default && value.trim().length > 0 && (
												<Button
													type="button"
													variant="ghost"
													size="xs"
													disabled={busy || needsReload}
													onClick={() => updateField(field.key, "")}
												>
													Default
												</Button>
											)}
										</div>
										{value.trim().length > 0 &&
											!isValidHexColor(value.trim()) && (
												<p className="text-xs text-destructive">
													Use a valid hex color such as{" "}
													{field.default ?? "#RRGGBB"}.
												</p>
											)}
									</div>
								) : field.type === "text" ? (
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

				{editableFields.length > 0 && (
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
									disabled={
										busy ||
										busyImageKey !== null ||
										!isDirty ||
										missingRequired ||
										invalidColor
									}
								>
									{busy ? "Saving…" : "Save settings"}
								</Button>
							</>
						)}
					</div>
				)}
			</form>
		</section>
	);
}
