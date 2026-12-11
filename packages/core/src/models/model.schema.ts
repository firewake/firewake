import { z } from "zod";

import { attributeNameSchema, entityNameSchema } from "./model-name";

export const CORE_ATTRIBUTE_TYPES = [
	"string",
	"number",
	"boolean",
	"date",
	"enum",
	"json",
] as const;

export type CoreAttributeType = (typeof CORE_ATTRIBUTE_TYPES)[number];

export const CORE_RELATION_TYPES = [
	"one-to-one",
	"one-to-many",
	"many-to-one",
	"many-to-many",
] as const;

export type CoreRelationType = (typeof CORE_RELATION_TYPES)[number];

export const RELATION_ON_DELETE_ACTIONS = [
	"cascade",
	"restrict",
	"setNull",
] as const;

export type RelationOnDeleteAction =
	(typeof RELATION_ON_DELETE_ACTIONS)[number];

export const coreBaseAttributeShape = {
	required: z.boolean().optional(),
	unique: z.boolean().optional(),
	description: z.string().trim().min(1).optional(),
} as const;

const coreBaseRelationShape = {
	target: entityNameSchema,
	inverse: attributeNameSchema.optional(),
	description: z.string().trim().min(1).optional(),
} as const;

const relationOnDeleteSchema = z.enum(RELATION_ON_DELETE_ACTIONS);

const oneToOneRelationBranch = z.strictObject({
	type: z.literal("one-to-one"),
	required: z.boolean().optional(),
	onDelete: relationOnDeleteSchema.optional(),
	...coreBaseRelationShape,
});

const manyToOneRelationBranch = z.strictObject({
	type: z.literal("many-to-one"),
	required: z.boolean().optional(),
	onDelete: relationOnDeleteSchema.optional(),
	...coreBaseRelationShape,
});

const oneToManyRelationBranch = z.strictObject({
	type: z.literal("one-to-many"),
	...coreBaseRelationShape,
});

const manyToManyRelationBranch = z.strictObject({
	type: z.literal("many-to-many"),
	through: entityNameSchema.optional(),
	...coreBaseRelationShape,
});

export const coreRelationSchema = z.discriminatedUnion("type", [
	oneToOneRelationBranch,
	oneToManyRelationBranch,
	manyToOneRelationBranch,
	manyToManyRelationBranch,
]);

export type ModelRelation = z.infer<typeof coreRelationSchema>;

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

const RESERVED_CORE_ATTRIBUTE_KEYS = new Set<string>([
	"type",
	"values",
	"default",
	...Object.keys(coreBaseAttributeShape),
]);

export type AttributeSchemaExtension = z.ZodObject<z.ZodRawShape>;

export function composeAttributeSchema(
	extensions: readonly AttributeSchemaExtension[] = [],
) {
	const mergedExtensionShape: Record<string, z.core.$ZodType> = {};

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
			mergedExtensionShape[key] = fieldSchema;
		}
	}

	const shared = { ...coreBaseAttributeShape, ...mergedExtensionShape };

	const stringLikeBranch = z.strictObject({
		type: z.enum(["string", "date"]),
		default: z.string().optional(),
		...shared,
	});

	const numberBranch = z.strictObject({
		type: z.literal("number"),
		default: z.number().optional(),
		...shared,
	});

	const booleanBranch = z.strictObject({
		type: z.literal("boolean"),
		default: z.boolean().optional(),
		...shared,
	});

	const jsonBranch = z.strictObject({
		type: z.literal("json"),
		...shared,
	});

	const enumBranch = z
		.strictObject({
			type: z.literal("enum"),
			values: enumValuesSchema,
			default: z.string().optional(),
			...shared,
		})
		.superRefine((attribute, context) => {
			if (
				attribute.default !== undefined &&
				!attribute.values.includes(attribute.default)
			) {
				context.addIssue({
					code: "custom",
					path: ["default"],
					message: `Default value "${attribute.default}" must be one of the enum values.`,
				});
			}
		});

	return z.discriminatedUnion("type", [
		stringLikeBranch,
		numberBranch,
		booleanBranch,
		jsonBranch,
		enumBranch,
	]);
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
			relations: z.record(attributeNameSchema, coreRelationSchema).optional(),
		})
		.superRefine((model, context) => {
			if (!model.relations) return;
			for (const relationKey of Object.keys(model.relations)) {
				if (Object.hasOwn(model.attributes, relationKey)) {
					context.addIssue({
						code: "custom",
						path: ["relations", relationKey],
						message: `Relation "${relationKey}" conflicts with an existing attribute of the same name.`,
					});
				}
			}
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
