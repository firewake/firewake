import type {
	CoreRelationType,
	LoadedModel,
	ModelRelation,
	RelationOnDeleteAction,
} from "@firewake/core";
import { Check, ChevronsUpDown, Plus, Search, Table2 } from "lucide-react";
import { Popover } from "radix-ui";
import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StudioRelationInput } from "@/models.functions";
import { selectClassName } from "./model-helpers";

const RELATION_TYPE_LABELS: Record<CoreRelationType, string> = {
	"one-to-one": "1:1 (one-to-one)",
	"one-to-many": "1:N (one-to-many)",
	"many-to-one": "N:1 (many-to-one)",
	"many-to-many": "M:N (many-to-many)",
};

const EXPECTED_INVERSE: Record<CoreRelationType, CoreRelationType> = {
	"one-to-one": "one-to-one",
	"one-to-many": "many-to-one",
	"many-to-one": "one-to-many",
	"many-to-many": "many-to-many",
};

export interface RelationFormInitial {
	mode: "add" | "edit";
	name: string;
	relation?: ModelRelation;
	defaultTarget?: string;
}

function toRelationPayload(fields: {
	type: CoreRelationType;
	target: string;
	required: boolean;
	onDelete: string;
	through: string;
	inverse: string;
	description: string;
}): StudioRelationInput {
	const payload: StudioRelationInput = {
		type: fields.type,
		target: fields.target.trim(),
	};

	const isFkOwner =
		fields.type === "one-to-one" || fields.type === "many-to-one";

	if (isFkOwner && fields.required) {
		payload.required = true;
	}
	if (isFkOwner && fields.onDelete) {
		payload.onDelete = fields.onDelete as RelationOnDeleteAction;
	}
	if (fields.type === "many-to-many" && fields.through.trim()) {
		payload.through = fields.through.trim();
	}
	if (fields.inverse.trim()) {
		payload.inverse = fields.inverse.trim();
	}
	if (fields.description.trim()) {
		payload.description = fields.description.trim();
	}

	return payload;
}

function TargetEntityCombobox({
	id,
	value,
	sourceModelName,
	allModels,
	disabled,
	onChange,
}: {
	id: string;
	value: string;
	sourceModelName: string;
	allModels: readonly LoadedModel[];
	disabled: boolean;
	onChange: (nextTarget: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const searchInputRef = useRef<HTMLInputElement>(null);

	const trimmedQuery = query.trim();
	const lowerQuery = trimmedQuery.toLowerCase();

	const filteredModels = allModels.filter(
		(model) =>
			model.name.toLowerCase().includes(lowerQuery) ||
			(model.config.description?.toLowerCase().includes(lowerQuery) ?? false),
	);

	const exactMatch = allModels.some(
		(model) => model.name.toLowerCase() === lowerQuery,
	);
	const canUseCustom = trimmedQuery.length > 0 && !exactMatch;
	const optionCount = filteredModels.length + (canUseCustom ? 1 : 0);
	const clampedIndex =
		optionCount === 0 ? -1 : Math.min(activeIndex, optionCount - 1);

	const selectedExists =
		value.trim().length > 0 &&
		allModels.some((model) => model.name === value.trim());

	function selectValue(next: string) {
		onChange(next);
		setOpen(false);
		setQuery("");
		setActiveIndex(0);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "ArrowDown") {
			event.preventDefault();
			if (optionCount > 0) {
				setActiveIndex((prev) => (prev + 1) % optionCount);
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			if (optionCount > 0) {
				setActiveIndex((prev) => (prev - 1 + optionCount) % optionCount);
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			if (clampedIndex >= 0 && clampedIndex < filteredModels.length) {
				const picked = filteredModels[clampedIndex];
				if (picked) selectValue(picked.name);
			} else if (canUseCustom && clampedIndex === filteredModels.length) {
				selectValue(trimmedQuery);
			}
		}
	}

	return (
		<Popover.Root
			open={open}
			onOpenChange={(nextOpen) => {
				setOpen(nextOpen);
				if (nextOpen) {
					setQuery("");
					setActiveIndex(0);
				}
			}}
		>
			<Popover.Trigger asChild>
				<button
					id={id}
					type="button"
					role="combobox"
					aria-expanded={open}
					aria-haspopup="listbox"
					disabled={disabled}
					className="flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm transition-colors outline-none hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
				>
					<span className="flex min-w-0 items-center gap-2">
						{value ? (
							<>
								<Table2
									className="size-3.5 shrink-0 text-muted-foreground"
									aria-hidden="true"
								/>
								<span className="truncate font-mono text-xs font-medium text-foreground">
									{value}
								</span>
								{!selectedExists && (
									<span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
										missing
									</span>
								)}
							</>
						) : (
							<span className="text-muted-foreground">Select entity…</span>
						)}
					</span>
					<ChevronsUpDown
						className="size-3.5 shrink-0 text-muted-foreground/70"
						aria-hidden="true"
					/>
				</button>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					align="start"
					sideOffset={4}
					onOpenAutoFocus={(event) => {
						event.preventDefault();
						searchInputRef.current?.focus();
					}}
					className="z-50 w-(--radix-popover-trigger-width) min-w-56 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
				>
					<div className="flex items-center gap-2 border-b px-2.5 py-2">
						<Search
							className="size-3.5 shrink-0 text-muted-foreground"
							aria-hidden="true"
						/>
						<input
							ref={searchInputRef}
							type="text"
							value={query}
							onChange={(event) => {
								setQuery(event.currentTarget.value);
								setActiveIndex(0);
							}}
							onKeyDown={handleKeyDown}
							placeholder="Search or type entity…"
							aria-label="Search target entities"
							className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
						/>
					</div>

					<div
						role="listbox"
						aria-label="Target entities"
						className="max-h-56 overflow-y-auto p-1"
					>
						{filteredModels.map((model, index) => {
							const isSelected = model.name === value;
							const isActive = index === clampedIndex;
							return (
								<button
									key={model.name}
									type="button"
									role="option"
									aria-selected={isSelected}
									onMouseEnter={() => setActiveIndex(index)}
									onClick={() => selectValue(model.name)}
									className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
										isActive
											? "bg-accent text-accent-foreground"
											: "text-foreground hover:bg-accent/60"
									}`}
								>
									<span className="flex min-w-0 items-center gap-2">
										<Table2
											className="size-3.5 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
										<span className="min-w-0">
											<span className="flex items-center gap-1.5">
												<span className="truncate font-mono font-medium">
													{model.name}
												</span>
												{model.name === sourceModelName && (
													<span className="rounded bg-muted px-1 py-0.2 text-[10px] text-muted-foreground">
														self
													</span>
												)}
											</span>
											{model.config.description && (
												<span className="block truncate text-[11px] text-muted-foreground">
													{model.config.description}
												</span>
											)}
										</span>
									</span>
									{isSelected && (
										<Check
											className="size-3.5 shrink-0 text-brand"
											aria-hidden="true"
										/>
									)}
								</button>
							);
						})}

						{canUseCustom && (
							<button
								type="button"
								role="option"
								aria-selected={value === trimmedQuery}
								onMouseEnter={() => setActiveIndex(filteredModels.length)}
								onClick={() => selectValue(trimmedQuery)}
								className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
									clampedIndex === filteredModels.length
										? "bg-accent text-accent-foreground"
										: "text-foreground hover:bg-accent/60"
								}`}
							>
								<span className="flex min-w-0 items-center gap-2">
									<Plus
										className="size-3.5 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
									<span className="truncate">
										Use{" "}
										<code className="font-mono font-medium">
											{trimmedQuery}
										</code>
									</span>
								</span>
								<span className="shrink-0 text-[10px] text-muted-foreground">
									new
								</span>
							</button>
						)}

						{filteredModels.length === 0 && !canUseCustom && (
							<p className="px-2 py-4 text-center text-xs text-muted-foreground">
								No entities found.
							</p>
						)}
					</div>
				</Popover.Content>
			</Popover.Portal>
		</Popover.Root>
	);
}

export function ModelRelationForm({
	sourceModelName,
	allModels,
	initial,
	relationTypes,
	onDeleteActions,
	disabled,
	busy,
	onSubmit,
	onCancel,
}: {
	sourceModelName: string;
	allModels: readonly LoadedModel[];
	initial: RelationFormInitial;
	relationTypes: readonly CoreRelationType[];
	onDeleteActions: readonly RelationOnDeleteAction[];
	disabled: boolean;
	busy: boolean;
	onSubmit: (relationName: string, relation: StudioRelationInput) => void;
	onCancel: () => void;
}) {
	const rel = initial.relation;
	const [name, setName] = useState(initial.name);
	const [type, setType] = useState<CoreRelationType>(
		rel?.type ?? "many-to-one",
	);
	const [target, setTarget] = useState(
		rel?.target ?? initial.defaultTarget ?? "",
	);
	const [required, setRequired] = useState(
		rel && (rel.type === "one-to-one" || rel.type === "many-to-one")
			? Boolean(rel.required)
			: false,
	);
	const [onDelete, setOnDelete] = useState<string>(
		rel && (rel.type === "one-to-one" || rel.type === "many-to-one")
			? (rel.onDelete ?? "")
			: "",
	);
	const [through, setThrough] = useState(
		rel?.type === "many-to-many" ? (rel.through ?? "") : "",
	);
	const [inverse, setInverse] = useState(rel?.inverse ?? "");
	const [description, setDescription] = useState(rel?.description ?? "");

	const isFkOwner = type === "one-to-one" || type === "many-to-one";
	const targetModel = allModels.find((m) => m.name === target.trim());
	const expectedInverseType = EXPECTED_INVERSE[type];
	const compatibleInverseOptions = targetModel
		? Object.entries(targetModel.config.relations ?? {})
				.filter(
					([relName, candidate]) =>
						candidate.target === sourceModelName &&
						candidate.type === expectedInverseType &&
						!(targetModel.name === sourceModelName && relName === name.trim()),
				)
				.map(([relName]) => relName)
		: [];

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!name.trim() || !target.trim()) return;
		onSubmit(
			name.trim(),
			toRelationPayload({
				type,
				target,
				required,
				onDelete,
				through,
				inverse,
				description,
			}),
		);
	}

	return (
		<form className="space-y-4" onSubmit={handleSubmit}>
			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label htmlFor="rel-name">Name</Label>
					<Input
						id="rel-name"
						placeholder="customer"
						value={name}
						onChange={(event) => setName(event.currentTarget.value)}
						disabled={disabled || initial.mode === "edit"}
						autoFocus={initial.mode === "add"}
						className="font-mono"
						required
					/>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="rel-type">Cardinality</Label>
					<select
						id="rel-type"
						value={type}
						onChange={(event) =>
							setType(event.currentTarget.value as CoreRelationType)
						}
						disabled={disabled}
						className={selectClassName}
					>
						{relationTypes.map((option) => (
							<option key={option} value={option}>
								{RELATION_TYPE_LABELS[option]}
							</option>
						))}
					</select>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="rel-target">Target entity</Label>
					<TargetEntityCombobox
						id="rel-target"
						value={target}
						sourceModelName={sourceModelName}
						allModels={allModels}
						disabled={disabled}
						onChange={setTarget}
					/>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="rel-inverse">
						Inverse{" "}
						<span className="font-normal text-muted-foreground">
							(optional)
						</span>
					</Label>
					<Input
						id="rel-inverse"
						list="compatible-inverse-options"
						placeholder="orders"
						value={inverse}
						onChange={(event) => setInverse(event.currentTarget.value)}
						disabled={disabled}
						className="font-mono"
					/>
					<datalist id="compatible-inverse-options">
						{compatibleInverseOptions.map((option) => (
							<option key={option} value={option} />
						))}
					</datalist>
				</div>

				{isFkOwner && (
					<div className="space-y-1.5">
						<Label htmlFor="rel-on-delete">
							On delete{" "}
							<span className="font-normal text-muted-foreground">
								(optional)
							</span>
						</Label>
						<select
							id="rel-on-delete"
							value={onDelete}
							onChange={(event) => setOnDelete(event.currentTarget.value)}
							disabled={disabled}
							className={selectClassName}
						>
							<option value="">Default</option>
							{onDeleteActions.map((action) => (
								<option key={action} value={action}>
									{action}
								</option>
							))}
						</select>
					</div>
				)}

				{type === "many-to-many" && (
					<div className="space-y-1.5">
						<Label htmlFor="rel-through">
							Join table{" "}
							<span className="font-normal text-muted-foreground">
								(optional)
							</span>
						</Label>
						<Input
							id="rel-through"
							placeholder="order-tag"
							value={through}
							onChange={(event) => setThrough(event.currentTarget.value)}
							disabled={disabled}
							className="font-mono"
						/>
					</div>
				)}

				<div
					className={`space-y-1.5 ${
						type === "one-to-many" ? "sm:col-span-2" : ""
					}`}
				>
					<Label htmlFor="rel-description">
						Description{" "}
						<span className="font-normal text-muted-foreground">
							(optional)
						</span>
					</Label>
					<Input
						id="rel-description"
						placeholder="Short description"
						value={description}
						onChange={(event) => setDescription(event.currentTarget.value)}
						disabled={disabled}
					/>
				</div>
			</div>

			{isFkOwner && (
				<label
					className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
						required
							? "border-amber-500/35 bg-amber-500/6"
							: "border-border bg-surface/50 hover:bg-muted/40"
					} ${disabled ? "pointer-events-none opacity-50" : ""}`}
				>
					<input
						type="checkbox"
						checked={required}
						onChange={(event) => setRequired(event.currentTarget.checked)}
						disabled={disabled}
						className="mt-0.5 size-4 accent-brand"
					/>
					<span className="space-y-0.5">
						<span className="block text-sm leading-none font-medium">
							Required
						</span>
						<span className="block text-xs text-muted-foreground">
							Reference cannot be null
						</span>
					</span>
				</label>
			)}

			<DialogFooter>
				<Button
					type="button"
					variant="ghost"
					disabled={busy}
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={disabled || !name.trim() || !target.trim()}
				>
					{busy
						? "Saving…"
						: initial.mode === "add"
							? "Add relation"
							: "Save changes"}
				</Button>
			</DialogFooter>
		</form>
	);
}
