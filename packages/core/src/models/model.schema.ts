import { z } from "zod";

import { attributeNameSchema, entityNameSchema } from "./model-name";

export const CORE_SCALAR_ATTRIBUTE_TYPES = [
	"string",
	"number",
	"boolean",
	"date",
	"json",
] as const;

export const CORE_ATTRIBUTE_TYPES = [
	...CORE_SCALAR_ATTRIBUTE_TYPES,
	"enum",
] as const;

export type CoreScalarAttributeType =
	(typeof CORE_SCALAR_ATTRIBUTE_TYPES)[number];
export type CoreAttributeType = (typeof CORE_ATTRIBUTE_TYPES)[number];

export const attributeDefaultSchema = z.union([
	z.string(),
	z.number(),
	z.boolean(),
]);

export const coreBaseAttributeShape = {
	required: z.boolean().optional(),
	unique: z.boolean().optional(),
	description: z.string().trim().min(1).optional(),
	default: attributeDefaultSchema.optional(),
} as const;

const enumValuesSchema = z
	.array(z.string().trim().min(1, "Enum values must not be empty."))
	.min(1, "Enum attributes must define at least one value.")
	.superRefine((values, context) => {
		const seen = new Set<string>();
		for (const [index, value] of values.entries()) {
			if (seen.has(value)) {
				context.addIssue({
					code: "custom",
					path: [index],
					message: `Duplicate enum value "${value}".`,
				});
			}
			seen.add(value);
		}
	});

const coreScalarAttributeShape = {
	type: z.enum(CORE_SCALAR_ATTRIBUTE_TYPES),
	...coreBaseAttributeShape,
} as const;

const coreEnumAttributeShape = {
	type: z.literal("enum"),
	values: enumValuesSchema,
	...coreBaseAttributeShape,
} as const;

const RESERVED_CORE_ATTRIBUTE_KEYS = new Set<string>([
	...Object.keys(coreScalarAttributeShape),
	...Object.keys(coreEnumAttributeShape),
]);

export type AttributeSchemaExtension = z.ZodObject<z.ZodRawShape>;

export function composeAttributeSchema(
	extensions: readonly AttributeSchemaExtension[] = [],
) {
	const mergedExtensionShape: Record<string, z.ZodType> = {};

	for (const extension of extensions) {
		for (const [key, fieldSchema] of Object.entries(extension.shape)) {
			if (RESERVED_CORE_ATTRIBUTE_KEYS.has(key)) {
				throw new Error(
					`Attribute schema extension cannot override reserved core field "${key}".`,
				);
			}
			if (Object.hasOwn(mergedExtensionShape, key)) {
				throw new Error(`Duplicate attribute schema extension field "${key}".`);
			}
			mergedExtensionShape[key] = fieldSchema as z.ZodType;
		}
	}

	const scalarBranch = z.strictObject({
		...coreScalarAttributeShape,
		...mergedExtensionShape,
	});

	const enumBranch = z.strictObject({
		...coreEnumAttributeShape,
		...mergedExtensionShape,
	});

	return z.discriminatedUnion("type", [scalarBranch, enumBranch]);
}

export function composeModelSchema(
	extensions: readonly AttributeSchemaExtension[] = [],
) {
	const attributeSchema = composeAttributeSchema(extensions);

	return z
		.strictObject({
			schemaVersion: z.literal(1),
			name: entityNameSchema,
			description: z.string().trim().min(1).optional(),
			attributes: z.record(attributeNameSchema, attributeSchema),
		})
		.meta({
			title: "Firewake Entity Model",
			description: "Declarative Firewake entity model definition.",
		});
}

export const coreAttributeSchema = composeAttributeSchema();
export const coreModelSchema = composeModelSchema();

export type ModelAttribute = z.infer<typeof coreAttributeSchema>;
export type ModelConfig = z.infer<typeof coreModelSchema>;

export function modelSchemaToJsonSchema(
	schema: z.ZodType = coreModelSchema,
): Record<string, unknown> {
	return z.toJSONSchema(schema) as Record<string, unknown>;
}
