import type { CoreAttributeType, ModelAttribute } from "@firewake/core";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StudioAttributeInput } from "@/models.functions";
import { selectClassName } from "./model-helpers";

export interface AttributeFormInitial {
	mode: "add" | "edit";
	name: string;
	attribute?: ModelAttribute;
}

function toAttributePayload(fields: {
	type: CoreAttributeType;
	required: boolean;
	unique: boolean;
	description: string;
	defaultValue: string;
	enumValues: string;
}): StudioAttributeInput {
	const payload: StudioAttributeInput = { type: fields.type };

	if (fields.required) payload.required = true;
	if (fields.unique) payload.unique = true;
	if (fields.description.trim()) {
		payload.description = fields.description.trim();
	}

	if (fields.type === "enum") {
		payload.values = fields.enumValues
			.split(",")
			.map((value) => value.trim())
			.filter(Boolean);
	}

	const rawDefault = fields.defaultValue.trim();
	if (rawDefault && fields.type !== "json") {
		if (fields.type === "number") {
			payload.default = Number(rawDefault);
		} else if (fields.type === "boolean") {
			payload.default = rawDefault === "true";
		} else {
			payload.default = rawDefault;
		}
	}

	return payload;
}

export function ModelAttributeForm({
	initial,
	attributeTypes,
	disabled,
	busy,
	onSubmit,
	onCancel,
}: {
	initial: AttributeFormInitial;
	attributeTypes: readonly CoreAttributeType[];
	disabled: boolean;
	busy: boolean;
	onSubmit: (attributeName: string, attribute: StudioAttributeInput) => void;
	onCancel: () => void;
}) {
	const attr = initial.attribute;
	const [name, setName] = useState(initial.name);
	const [type, setType] = useState<CoreAttributeType>(attr?.type ?? "string");
	const [required, setRequired] = useState(Boolean(attr?.required));
	const [unique, setUnique] = useState(Boolean(attr?.unique));
	const [description, setDescription] = useState(attr?.description ?? "");
	const [defaultValue, setDefaultValue] = useState(
		attr && attr.type !== "json" && attr.default !== undefined
			? String(attr.default)
			: "",
	);
	const [enumValues, setEnumValues] = useState(
		attr?.type === "enum" ? attr.values.join(", ") : "",
	);

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		onSubmit(
			name.trim(),
			toAttributePayload({
				type,
				required,
				unique,
				description,
				defaultValue,
				enumValues,
			}),
		);
	}

	return (
		<form className="space-y-4" onSubmit={handleSubmit}>
			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label htmlFor="attr-name">Name</Label>
					<Input
						id="attr-name"
						placeholder="title"
						value={name}
						onChange={(event) => setName(event.currentTarget.value)}
						disabled={disabled || initial.mode === "edit"}
						autoFocus={initial.mode === "add"}
						className="font-mono"
						required
					/>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="attr-type">Type</Label>
					<select
						id="attr-type"
						value={type}
						onChange={(event) => {
							setType(event.currentTarget.value as CoreAttributeType);
							setDefaultValue("");
						}}
						disabled={disabled}
						className={selectClassName}
					>
						{attributeTypes.map((option) => (
							<option key={option} value={option}>
								{option}
							</option>
						))}
					</select>
				</div>

				{type === "enum" && (
					<div className="space-y-1.5 sm:col-span-2">
						<Label htmlFor="attr-values">Enum values (comma-separated)</Label>
						<Input
							id="attr-values"
							placeholder="draft, published, archived"
							value={enumValues}
							onChange={(event) => setEnumValues(event.currentTarget.value)}
							disabled={disabled}
							required
						/>
					</div>
				)}

				{type !== "json" && (
					<div className="space-y-1.5">
						<Label htmlFor="attr-default">
							Default{" "}
							<span className="font-normal text-muted-foreground">
								(optional)
							</span>
						</Label>
						{type === "boolean" ? (
							<select
								id="attr-default"
								value={defaultValue}
								onChange={(event) => setDefaultValue(event.currentTarget.value)}
								disabled={disabled}
								className={selectClassName}
							>
								<option value="">None</option>
								<option value="true">true</option>
								<option value="false">false</option>
							</select>
						) : (
							<Input
								id="attr-default"
								type={type === "number" ? "number" : "text"}
								step={type === "number" ? "any" : undefined}
								placeholder={type === "number" ? "0" : "Optional default"}
								value={defaultValue}
								onChange={(event) => setDefaultValue(event.currentTarget.value)}
								disabled={disabled}
							/>
						)}
					</div>
				)}

				<div
					className={`space-y-1.5 ${type === "json" ? "sm:col-span-2" : ""}`}
				>
					<Label htmlFor="attr-description">
						Description{" "}
						<span className="font-normal text-muted-foreground">
							(optional)
						</span>
					</Label>
					<Input
						id="attr-description"
						placeholder="What this attribute stores"
						value={description}
						onChange={(event) => setDescription(event.currentTarget.value)}
						disabled={disabled}
					/>
				</div>
			</div>

			<div className="grid gap-2.5 sm:grid-cols-2">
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
							Must always have a value
						</span>
					</span>
				</label>

				<label
					className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
						unique
							? "border-indigo-500/35 bg-indigo-500/6"
							: "border-border bg-surface/50 hover:bg-muted/40"
					} ${disabled ? "pointer-events-none opacity-50" : ""}`}
				>
					<input
						type="checkbox"
						checked={unique}
						onChange={(event) => setUnique(event.currentTarget.checked)}
						disabled={disabled}
						className="mt-0.5 size-4 accent-brand"
					/>
					<span className="space-y-0.5">
						<span className="block text-sm leading-none font-medium">
							Unique
						</span>
						<span className="block text-xs text-muted-foreground">
							No duplicate values allowed
						</span>
					</span>
				</label>
			</div>

			<DialogFooter>
				<Button
					type="button"
					variant="ghost"
					disabled={busy}
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button type="submit" disabled={disabled || !name.trim()}>
					{busy
						? "Saving…"
						: initial.mode === "add"
							? "Add attribute"
							: "Save changes"}
				</Button>
			</DialogFooter>
		</form>
	);
}
