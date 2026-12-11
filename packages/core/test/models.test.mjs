import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";

import {
	composeModelSchema,
	coreModelSchema,
	createModel,
	createWorkspace,
	deleteModel,
	findIncomingRelations,
	loadModels,
	modelFilePath,
	modelSchemaToJsonSchema,
	readModelSnapshot,
	removeModelAttribute,
	removeModelRelation,
	setModelDescription,
	updateModel,
	upsertModelAttribute,
	upsertModelRelation,
	validateModelRelations,
} from "../dist/index.mjs";

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-models-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

async function createTestWorkspace(t, name = "bakery") {
	const parent = tempDir(t);
	const created = await createWorkspace({ name, parentDirectory: parent });
	assert.equal(created.success, true);
	return created.workspace.rootDirectory;
}

test("coreModelSchema validates core scalar and enum attributes and rejects unknown keys", () => {
	const valid = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "blog-post",
		description: "Published article",
		attributes: {
			id: { type: "string", required: true, unique: true },
			views: { type: "number", default: 0 },
			published: { type: "boolean", default: false },
			publishedAt: { type: "date" },
			meta: { type: "json" },
			status: {
				type: "enum",
				values: ["draft", "published"],
				default: "draft",
			},
		},
	});
	assert.equal(valid.success, true);

	// Unknown attribute key is rejected (strict)
	const unknownAttrKey = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "product",
		attributes: {
			title: { type: "string", requried: true },
		},
	});
	assert.equal(unknownAttrKey.success, false);

	// Enum without values is rejected
	const enumNoValues = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "product",
		attributes: {
			status: { type: "enum", values: [] },
		},
	});
	assert.equal(enumNoValues.success, false);

	// Enum with duplicate values is rejected
	const enumDupValues = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "product",
		attributes: {
			status: { type: "enum", values: ["a", "a"] },
		},
	});
	assert.equal(enumDupValues.success, false);

	// Invalid entity names (uppercase, Windows reserved)
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "Product",
			attributes: {},
		}).success,
		false,
	);
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "con",
			attributes: {},
		}).success,
		false,
	);
});

test("composeModelSchema merges plugin extensions strictly and exports JSON Schema", () => {
	const dbExtension = z.object({
		dbColumn: z.string().min(1).optional(),
		indexed: z.boolean().optional(),
	});

	const composed = composeModelSchema([dbExtension]);

	const ok = composed.safeParse({
		schemaVersion: 1,
		name: "product",
		attributes: {
			sku: { type: "string", dbColumn: "sku_code", indexed: true },
			status: { type: "enum", values: ["active", "archived"], indexed: true },
		},
	});
	assert.equal(ok.success, true);

	const extraKey = composed.safeParse({
		schemaVersion: 1,
		name: "product",
		attributes: {
			sku: { type: "string", unknownKey: 123 },
		},
	});
	assert.equal(extraKey.success, false);

	// Reserved core key override throws
	assert.throws(
		() => composeModelSchema([z.object({ required: z.string().optional() })]),
		/reserved core field/,
	);

	// Duplicate extension key throws
	assert.throws(
		() =>
			composeModelSchema([
				z.object({ indexed: z.boolean().optional() }),
				z.object({ indexed: z.string().optional() }),
			]),
		/Duplicate attribute schema extension field/,
	);

	// JSON Schema export includes composed fields and strict additionalProperties
	const jsonSchema = modelSchemaToJsonSchema(composed);
	assert.equal(
		jsonSchema.$schema,
		"https://json-schema.org/draft/2020-12/schema",
	);
	assert.equal(jsonSchema.additionalProperties, false);
	const serialized = JSON.stringify(jsonSchema);
	assert.match(serialized, /"dbColumn"/);
	assert.match(serialized, /"indexed"/);
});

test("loadModels handles missing and empty models directory as valid", async (t) => {
	const root = await createTestWorkspace(t);

	const missingDir = await loadModels(root);
	assert.equal(missingDir.success, true);
	assert.deepEqual(missingDir.models, []);

	mkdirSync(join(root, "firewake", "models"), { recursive: true });
	const emptyDir = await loadModels(root);
	assert.equal(emptyDir.success, true);
	assert.deepEqual(emptyDir.models, []);
});

test("createModel, loadModels, updateModel, and deleteModel full lifecycle", async (t) => {
	const root = await createTestWorkspace(t);

	// Create starter entity
	const created = await createModel({
		rootDirectory: root,
		name: "product",
		description: "Store item",
	});
	assert.equal(created.success, true);
	assert.equal(created.model.name, "product");
	assert.equal(created.model.config.schemaVersion, 1);
	assert.equal(created.model.config.description, "Store item");
	assert.deepEqual(created.model.config.attributes.id, {
		type: "string",
		required: true,
		unique: true,
	});

	// Duplicate creation fails with MODEL_EXISTS
	const dup = await createModel({ rootDirectory: root, name: "product" });
	assert.equal(dup.success, false);
	assert.equal(dup.issues[0]?.code, "MODEL_EXISTS");

	// Invalid name fails with INVALID_NAME
	const bad = await createModel({ rootDirectory: root, name: "Bad Name" });
	assert.equal(bad.success, false);
	assert.equal(bad.issues[0]?.code, "INVALID_NAME");

	// Add comment to YAML and patch via updateModel (comment-preserving)
	const filePath = modelFilePath(root, "product");
	const originalYaml = readFileSync(filePath, "utf8");
	writeFileSync(filePath, `# Keep this comment\n${originalYaml}`, "utf8");

	const reloaded = await readModelSnapshot(root, "product");
	assert.equal(reloaded.success, true);

	// Stale revision fails with MODEL_CHANGED
	const staleUpdate = await updateModel({
		rootDirectory: root,
		name: "product",
		revision: created.model.revision,
		patch: [{ path: ["attributes", "title"], value: { type: "string" } }],
	});
	assert.equal(staleUpdate.success, false);
	assert.equal(staleUpdate.issues[0]?.code, "MODEL_CHANGED");

	// Valid patch succeeds and preserves comments
	const updated = await updateModel({
		rootDirectory: root,
		name: "product",
		revision: reloaded.model.revision,
		patch: [
			{
				path: ["attributes", "title"],
				value: { type: "string", required: true },
			},
			{
				path: ["attributes", "status"],
				value: { type: "enum", values: ["draft", "live"] },
			},
		],
	});
	assert.equal(updated.success, true);
	assert.equal(updated.model.config.attributes.title?.type, "string");
	assert.equal(updated.model.config.attributes.status?.type, "enum");
	assert.match(readFileSync(filePath, "utf8"), /^# Keep this comment/m);

	// Cannot patch name to mismatch filename
	const renameMismatch = await updateModel({
		rootDirectory: root,
		name: "product",
		revision: updated.model.revision,
		patch: [{ path: ["name"], value: "other-name" }],
	});
	assert.equal(renameMismatch.success, false);
	assert.equal(renameMismatch.issues[0]?.code, "INVALID_SCHEMA");

	// loadModels returns sorted list
	await createModel({ rootDirectory: root, name: "category" });
	const all = await loadModels(root);
	assert.equal(all.success, true);
	assert.deepEqual(
		all.models.map((m) => m.name),
		["category", "product"],
	);

	// Delete with stale revision fails
	const staleDelete = await deleteModel({
		rootDirectory: root,
		name: "product",
		revision: reloaded.model.revision,
	});
	assert.equal(staleDelete.success, false);
	assert.equal(staleDelete.issues[0]?.code, "MODEL_CHANGED");

	// Delete with current revision succeeds
	const deleted = await deleteModel({
		rootDirectory: root,
		name: "product",
		revision: updated.model.revision,
	});
	assert.equal(deleted.success, true);
	assert.equal(existsSync(filePath), false);
});

test("loadModels detects filename stem mismatch and supports schema extensions", async (t) => {
	const root = await createTestWorkspace(t);
	const modelsDir = join(root, "firewake", "models");
	mkdirSync(modelsDir, { recursive: true });

	writeFileSync(
		join(modelsDir, "product.yaml"),
		"schemaVersion: 1\nname: category\nattributes:\n  id:\n    type: string\n",
		"utf8",
	);

	const mismatch = await loadModels(root);
	assert.equal(mismatch.success, false);
	assert.equal(mismatch.issues[0]?.code, "NAME_MISMATCH");

	// Write model using an extension field
	writeFileSync(
		join(modelsDir, "product.yaml"),
		"schemaVersion: 1\nname: product\nattributes:\n  id:\n    type: string\n    dbColumn: product_id\n",
		"utf8",
	);

	// Strict core schema rejects it
	const withoutExt = await loadModels(root);
	assert.equal(withoutExt.success, false);
	assert.equal(withoutExt.issues[0]?.code, "INVALID_SCHEMA");

	// Passing extension accepts it
	const withExt = await loadModels(root, {
		extensions: [z.object({ dbColumn: z.string().optional() })],
	});
	assert.equal(withExt.success, true);
	assert.equal(withExt.models[0]?.config.attributes.id?.dbColumn, "product_id");
});

test("coreModelSchema enforces type-matched defaults", () => {
	// Number attribute with string default is rejected
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "product",
			attributes: { count: { type: "number", default: "not-a-number" } },
		}).success,
		false,
	);

	// Boolean attribute with number default is rejected
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "product",
			attributes: { active: { type: "boolean", default: 1 } },
		}).success,
		false,
	);

	// Enum default must be one of values
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "product",
			attributes: {
				status: {
					type: "enum",
					values: ["draft", "published"],
					default: "archived",
				},
			},
		}).success,
		false,
	);

	// JSON attribute does not accept scalar default
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "product",
			attributes: { meta: { type: "json", default: "foo" } },
		}).success,
		false,
	);
});

test("upsertModelAttribute preserves inline comments and plugin extension keys", async (t) => {
	const root = await createTestWorkspace(t);
	const modelsDir = join(root, "firewake", "models");
	mkdirSync(modelsDir, { recursive: true });

	const filePath = modelFilePath(root, "product");
	writeFileSync(
		filePath,
		[
			"schemaVersion: 1",
			"name: product",
			"attributes:",
			"  id:",
			"    # Primary identifier",
			"    type: string",
			"    required: true",
			"    dbColumn: product_id",
			"",
		].join("\n"),
		"utf8",
	);

	const extensions = [z.object({ dbColumn: z.string().optional() })];
	const initial = await readModelSnapshot(root, "product", { extensions });
	assert.equal(initial.success, true);

	const updated = await upsertModelAttribute({
		rootDirectory: root,
		name: "product",
		attributeName: "id",
		attribute: {
			type: "string",
			required: true,
			unique: true,
			description: "Primary key",
		},
		revision: initial.model.revision,
		extensions,
	});
	assert.equal(updated.success, true);
	assert.equal(updated.model.config.attributes.id?.dbColumn, "product_id");
	assert.equal(updated.model.config.attributes.id?.description, "Primary key");
	assert.match(readFileSync(filePath, "utf8"), /# Primary identifier/);

	const withDesc = await setModelDescription({
		rootDirectory: root,
		name: "product",
		description: "Store catalog item",
		revision: updated.model.revision,
		extensions,
	});
	assert.equal(withDesc.success, true);
	assert.equal(withDesc.model.config.description, "Store catalog item");

	const removed = await removeModelAttribute({
		rootDirectory: root,
		name: "product",
		attributeName: "id",
		revision: withDesc.model.revision,
		extensions,
	});
	assert.equal(removed.success, true);
	assert.deepEqual(removed.model.config.attributes, {});
});

test("coreModelSchema validates all relation cardinalities and rejects invalid fields or key collisions", () => {
	const valid = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "order",
		attributes: {
			id: { type: "string", required: true, unique: true },
		},
		relations: {
			customer: {
				type: "many-to-one",
				target: "customer",
				required: true,
				onDelete: "restrict",
				inverse: "orders",
			},
			invoice: {
				type: "one-to-one",
				target: "invoice",
				onDelete: "cascade",
			},
			items: {
				type: "one-to-many",
				target: "order-item",
				inverse: "order",
			},
			tags: {
				type: "many-to-many",
				target: "tag",
				through: "order-tag",
				description: "Order labels",
			},
		},
	});
	assert.equal(valid.success, true);

	// Disallow `through` on one-to-many
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "order",
			attributes: {},
			relations: {
				items: { type: "one-to-many", target: "order-item", through: "x" },
			},
		}).success,
		false,
	);

	// Disallow `required` on many-to-many
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "order",
			attributes: {},
			relations: {
				tags: { type: "many-to-many", target: "tag", required: true },
			},
		}).success,
		false,
	);

	// Disallow `onDelete` on one-to-many
	assert.equal(
		coreModelSchema.safeParse({
			schemaVersion: 1,
			name: "order",
			attributes: {},
			relations: {
				items: {
					type: "one-to-many",
					target: "order-item",
					onDelete: "cascade",
				},
			},
		}).success,
		false,
	);

	// Reject attribute/relation name collision
	const collision = coreModelSchema.safeParse({
		schemaVersion: 1,
		name: "order",
		attributes: {
			customer: { type: "string" },
		},
		relations: {
			customer: { type: "many-to-one", target: "customer" },
		},
	});
	assert.equal(collision.success, false);
});

test("upsertModelRelation and removeModelRelation preserve YAML comments and clean up empty relations block", async (t) => {
	const root = await createTestWorkspace(t);
	const created = await createModel({ rootDirectory: root, name: "order" });
	assert.equal(created.success, true);

	const filePath = modelFilePath(root, "order");
	writeFileSync(
		filePath,
		[
			"schemaVersion: 1",
			"name: order",
			"# Core fields",
			"attributes:",
			"  id:",
			"    type: string",
			"    required: true",
			"",
		].join("\n"),
		"utf8",
	);

	const initial = await readModelSnapshot(root, "order");
	assert.equal(initial.success, true);

	const added = await upsertModelRelation({
		rootDirectory: root,
		name: "order",
		relationName: "customer",
		relation: {
			type: "many-to-one",
			target: "customer",
			required: true,
			onDelete: "restrict",
		},
		revision: initial.model.revision,
	});
	assert.equal(added.success, true);
	assert.equal(added.model.config.relations?.customer?.target, "customer");
	assert.match(readFileSync(filePath, "utf8"), /# Core fields/);

	// Update cardinality from many-to-one to many-to-many clears FK-only fields
	const changed = await upsertModelRelation({
		rootDirectory: root,
		name: "order",
		relationName: "customer",
		relation: {
			type: "many-to-many",
			target: "customer",
			through: "order-customer",
		},
		revision: added.model.revision,
	});
	assert.equal(changed.success, true);
	assert.equal(changed.model.config.relations?.customer?.type, "many-to-many");
	assert.doesNotMatch(readFileSync(filePath, "utf8"), /onDelete:/);

	// Deleting the last relation removes the entire relations block
	const removed = await removeModelRelation({
		rootDirectory: root,
		name: "order",
		relationName: "customer",
		revision: changed.model.revision,
	});
	assert.equal(removed.success, true);
	assert.equal(removed.model.config.relations, undefined);
	assert.doesNotMatch(readFileSync(filePath, "utf8"), /^relations:/m);
});

test("loadModels and validateModelRelations report missing targets as warnings, incompatible inverses as errors, and support self-relations", async (t) => {
	const root = await createTestWorkspace(t);
	const order = await createModel({ rootDirectory: root, name: "order" });
	const customer = await createModel({ rootDirectory: root, name: "customer" });
	const category = await createModel({ rootDirectory: root, name: "category" });
	assert.equal(order.success && customer.success && category.success, true);

	// Valid self-relation on category (parent N:1 <-> children 1:N)
	const catParent = await upsertModelRelation({
		rootDirectory: root,
		name: "category",
		relationName: "parent",
		relation: { type: "many-to-one", target: "category", inverse: "children" },
		revision: category.model.revision,
	});
	assert.equal(catParent.success, true);
	const catChildren = await upsertModelRelation({
		rootDirectory: root,
		name: "category",
		relationName: "children",
		relation: { type: "one-to-many", target: "category", inverse: "parent" },
		revision: catParent.model.revision,
	});
	assert.equal(catChildren.success, true);

	// Missing target + missing inverse field produce non-blocking warnings
	const orderWithMissing = await upsertModelRelation({
		rootDirectory: root,
		name: "order",
		relationName: "invoice",
		relation: { type: "one-to-one", target: "invoice" },
		revision: order.model.revision,
	});
	assert.equal(orderWithMissing.success, true);
	const orderWithCustomer = await upsertModelRelation({
		rootDirectory: root,
		name: "order",
		relationName: "customer",
		relation: { type: "many-to-one", target: "customer", inverse: "orders" },
		revision: orderWithMissing.model.revision,
	});
	assert.equal(orderWithCustomer.success, true);

	const loadedWithWarnings = await loadModels(root);
	assert.equal(loadedWithWarnings.success, true);
	assert.equal(loadedWithWarnings.warnings.length, 2);
	assert.ok(
		loadedWithWarnings.warnings.some(
			(w) => w.code === "UNKNOWN_RELATION_TARGET",
		),
	);
	assert.ok(
		loadedWithWarnings.warnings.some(
			(w) => w.code === "UNKNOWN_RELATION_INVERSE",
		),
	);

	// Incoming references lookup
	const incomingToCustomer = findIncomingRelations(
		loadedWithWarnings.models,
		"customer",
	);
	assert.equal(incomingToCustomer.length, 1);
	assert.equal(incomingToCustomer[0]?.sourceModel, "order");
	assert.equal(incomingToCustomer[0]?.relationName, "customer");

	// upsertModelRelation rejects incompatible inverse BEFORE writing to disk
	const badInverse = await upsertModelRelation({
		rootDirectory: root,
		name: "customer",
		relationName: "orders",
		relation: { type: "many-to-one", target: "order", inverse: "customer" },
		revision: customer.model.revision,
	});
	assert.equal(badInverse.success, false);
	assert.ok(
		badInverse.issues.some((i) => i.code === "INVALID_RELATION_INVERSE"),
	);

	// Stale revision takes precedence over graph conflict
	const staleSave = await upsertModelRelation({
		rootDirectory: root,
		name: "customer",
		relationName: "orders",
		relation: { type: "many-to-one", target: "order", inverse: "customer" },
		revision: "0".repeat(64),
	});
	assert.equal(staleSave.success, false);
	assert.equal(staleSave.issues[0]?.code, "MODEL_CHANGED");

	// Hand-edited incompatible inverse on disk -> loadModels fails with INVALID_RELATION_INVERSE
	writeFileSync(
		modelFilePath(root, "customer"),
		[
			"schemaVersion: 1",
			"name: customer",
			"attributes:",
			"  id:",
			"    type: string",
			"relations:",
			"  orders:",
			"    type: many-to-one",
			"    target: order",
			"    inverse: customer",
			"",
		].join("\n"),
		"utf8",
	);

	const failedGraph = await loadModels(root);
	assert.equal(failedGraph.success, false);
	assert.ok(
		failedGraph.issues.some((i) => i.code === "INVALID_RELATION_INVERSE"),
	);

	// Direct validateModelRelations check for invalid self-inverse on one-to-many
	const selfError = validateModelRelations([
		{
			name: "node",
			filePath: "/tmp/node.yaml",
			revision: "0".repeat(64),
			config: {
				schemaVersion: 1,
				name: "node",
				attributes: {},
				relations: {
					children: {
						type: "one-to-many",
						target: "node",
						inverse: "children",
					},
				},
			},
		},
	]);
	assert.equal(selfError.errors.length, 1);
	assert.equal(selfError.errors[0]?.code, "INVALID_RELATION_INVERSE");
});
