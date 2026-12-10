import type { CoreAttributeType, ModelAttribute } from "@firewake/core";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StudioAttributeInput } from "@/models.functions";

const selectClassName =
	"flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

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
		<form
			className="space-y-4 rounded-lg border bg-muted/30 p-4"
			onSubmit={handleSubmit}
		>
			<h3 className="text-sm font-medium">
				{initial.mode === "add"
					? "New attribute"
					: `Edit attribute "${initial.name}"`}
			</h3>

			<div className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label htmlFor="attr-name">Name</Label>
					<Input
						id="attr-name"
						placeholder="title"
						value={name}
						onChange={(event) => setName(event.currentTarget.value)}
						disabled={disabled || initial.mode === "edit"}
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
						<Label htmlFor="attr-default">Default (optional)</Label>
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

				<div className="space-y-1.5">
					<Label htmlFor="attr-description">Description (optional)</Label>
					<Input
						id="attr-description"
						placeholder="What this attribute stores"
						value={description}
						onChange={(event) => setDescription(event.currentTarget.value)}
						disabled={disabled}
					/>
				</div>
			</div>

			<div className="flex flex-wrap gap-6 text-sm">
				<label className="inline-flex items-center gap-2">
					<input
						type="checkbox"
						checked={required}
						onChange={(event) => setRequired(event.currentTarget.checked)}
						disabled={disabled}
					/>
					Required
				</label>
				<label className="inline-flex items-center gap-2">
					<input
						type="checkbox"
						checked={unique}
						onChange={(event) => setUnique(event.currentTarget.checked)}
						disabled={disabled}
					/>
					Unique
				</label>
			</div>

			<div className="flex flex-wrap gap-2">
				<Button type="submit" size="sm" disabled={disabled}>
					{busy
						? "Saving…"
						: initial.mode === "add"
							? "Add attribute"
							: "Save attribute"}
				</Button>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					disabled={busy}
					onClick={onCancel}
				>
					Cancel
				</Button>
			</div>
		</form>
	);
}
