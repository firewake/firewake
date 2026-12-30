import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
	createModel,
	createWorkspace,
	readWorkspaceSnapshot,
	updateWorkspacePluginConfig,
	upsertModelRelation,
} from "@firewake/core";
import { startMockRegistry } from "../../../packages/core/test/mock-registry.mjs";
import { startStudio } from "../runtime/listen.mjs";

function tempDir(t) {
	const dir = mkdtempSync(join(tmpdir(), "firewake-studio-test-"));
	t.after(() => rmSync(dir, { force: true, recursive: true }));
	return dir;
}

function getFreePort() {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address ? address.port : 0;
			server.close((error) => {
				if (error) reject(error);
				else resolve(port);
			});
		});
		server.once("error", reject);
	});
}

test("Studio renders Dashboard, Project, and /plugins for a typed workspace", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "thirdparty-plugin-fake-type",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "fake-type",
				kind: "project-type",
				displayName: "Fake Type",
				description: "Test project-type plugin",
				commands: {
					new: {
						default: [[process.execPath, "-e", "process.exit(0)"]],
					},
				},
				config: {
					fields: [
						{
							key: "title",
							type: "string",
							label: "Page title",
							description: "Shown in browser tabs",
							required: false,
							studio: { placement: "project" },
						},
						{
							key: "description",
							type: "text",
							label: "Meta description",
							required: false,
							studio: { placement: "project" },
						},
						{
							key: "logo",
							type: "image",
							label: "Brand logo",
							accept: [".svg", ".png"],
							output: "public/brand/logo{{extension}}",
							defaultAsset: "assets/default-logo.svg",
							studio: { placement: "project" },
						},
						{
							key: "primaryColor",
							type: "color",
							label: "Primary color",
							default: "#e25822",
							studio: { placement: "project" },
						},
					],
				},
				customIdentifierStart: {
					ts: "// Custom {{Identifier}} START",
					tsx: "// Custom {{Identifier}} START",
				},
				customIdentifierEnd: {
					ts: "// Custom {{Identifier}} END",
					tsx: "// Custom {{Identifier}} END",
				},
				templates: [
					{
						id: "entity-types",
						scope: "entity",
						type: "ts",
						source: "templates/entity.ts.hbs",
						output: "src/models/{{entity.name}}.ts",
						description: "Generated entity interface",
					},
					{
						id: "client-widget",
						scope: "workspace",
						type: "tsx",
						source: "templates/widget.tsx.hbs",
						output: "src/components/widget.tsx",
						description:
							"Client component with protected StateManagement region",
					},
				],
			},
		},
		{
			"assets/default-logo.svg":
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#e25822"/></svg>\n',
			"templates/entity.ts.hbs":
				'export interface {{pascalCase entity.name}} {\n\t{{#customRegion "Fields"}}\n\t{{/customRegion}}\n}\n',
			"templates/widget.tsx.hbs":
				'"use client";\nimport { useState } from "react";\nexport function Widget() {\n\t{{#customRegion "StateManagement"}}\n\tconst [filter, setFilter] = useState("");\n\t{{/customRegion}}\n\treturn <div>{filter}</div>;\n}\n',
		},
	);

	const created = await createWorkspace({
		name: "studio-demo",
		parentDirectory: base,
		type: "thirdparty-plugin-fake-type",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));

	const projectRoot = join(base, "studio-demo");
	const createdModel = await createModel({
		rootDirectory: projectRoot,
		name: "product",
		description: "Store item",
	});
	assert.equal(createdModel.success, true);

	const secondModel = await createModel({
		rootDirectory: projectRoot,
		name: "customer",
		description: "Registered buyer",
	});
	assert.equal(secondModel.success, true);

	const relToCustomer = await upsertModelRelation({
		rootDirectory: projectRoot,
		name: "product",
		relationName: "owner",
		relation: {
			type: "many-to-one",
			target: "customer",
			required: true,
		},
		revision: createdModel.model.revision,
	});
	assert.equal(relToCustomer.success, true);

	const relToMissing = await upsertModelRelation({
		rootDirectory: projectRoot,
		name: "product",
		relationName: "categories",
		relation: {
			type: "many-to-many",
			target: "category",
		},
		revision: relToCustomer.model.revision,
	});
	assert.equal(relToMissing.success, true);

	const port = await getFreePort();
	const studio = await startStudio({ projectRoot, port });

	try {
		const homeRes = await fetch(`${studio.url}/`);
		assert.equal(homeRes.status, 200);
		const homeHtml = await homeRes.text();
		assert.match(homeHtml, /studio-demo/);
		assert.match(homeHtml, /Generate/);
		assert.match(homeHtml, /Fake Type/);
		assert.match(homeHtml, /product/);
		assert.match(homeHtml, /customer/);

		const pluginsRes = await fetch(`${studio.url}/plugins`);
		assert.equal(pluginsRes.status, 200);
		const pluginsHtml = await pluginsRes.text();
		assert.match(pluginsHtml, /thirdparty-plugin-fake-type/);
		assert.match(pluginsHtml, /Add integration plugin/);

		const projectRes = await fetch(`${studio.url}/project`);
		assert.equal(projectRes.status, 200);
		const projectHtml = await projectRes.text();
		assert.match(projectHtml, /Project type/);
		assert.match(projectHtml, /Fake Type/);
		assert.match(projectHtml, /Fake Type settings/);
		assert.match(projectHtml, /Page title/);
		assert.match(projectHtml, /Meta description/);
		assert.match(projectHtml, /Brand logo/);
		assert.match(projectHtml, /Plugin default asset/);
		assert.match(projectHtml, /Primary color/);
		assert.match(projectHtml, /type="color"/);

		// Save plugin config and verify Studio renders updated values + rejects stale revisions.
		const snapshot = await readWorkspaceSnapshot(projectRoot);
		assert.equal(snapshot.success, true);
		const savedConfig = await updateWorkspacePluginConfig({
			rootDirectory: projectRoot,
			pluginId: "fake-type",
			values: {
				title: "Studio Bakery",
				description: "Warm croissants",
			},
			revision: snapshot.revision,
		});
		assert.equal(savedConfig.success, true);

		const staleConfig = await updateWorkspacePluginConfig({
			rootDirectory: projectRoot,
			pluginId: "fake-type",
			values: { title: "Stale" },
			revision: snapshot.revision,
		});
		assert.equal(staleConfig.success, false);
		assert.equal(staleConfig.issues[0]?.code, "WORKSPACE_CHANGED");

		const updatedProjectRes = await fetch(`${studio.url}/project`);
		assert.equal(updatedProjectRes.status, 200);
		const updatedProjectHtml = await updatedProjectRes.text();
		assert.match(updatedProjectHtml, /Studio Bakery/);
		assert.match(updatedProjectHtml, /Warm croissants/);

		const modelsListRes = await fetch(`${studio.url}/models`);
		assert.equal(modelsListRes.status, 200);
		const modelsListHtml = await modelsListRes.text();
		assert.match(modelsListHtml, /product/);
		assert.match(modelsListHtml, /Store item/);
		assert.match(modelsListHtml, /customer/);
		assert.match(modelsListHtml, /Registered buyer/);

		const productDetailRes = await fetch(`${studio.url}/models/product`);
		assert.equal(productDetailRes.status, 200);
		const productDetailHtml = await productDetailRes.text();
		assert.match(productDetailHtml, /product/);
		assert.match(productDetailHtml, /Store item/);
		assert.match(productDetailHtml, /Attributes/);
		assert.match(productDetailHtml, /Relations/);
		assert.match(productDetailHtml, /owner/);
		assert.match(productDetailHtml, /N:1/);
		assert.match(productDetailHtml, /categories/);
		assert.match(productDetailHtml, /M:N/);
		assert.match(productDetailHtml, /missing/);

		const customerDetailRes = await fetch(`${studio.url}/models/customer`);
		assert.equal(customerDetailRes.status, 200);
		const customerDetailHtml = await customerDetailRes.text();
		assert.match(customerDetailHtml, /customer/);
		assert.match(customerDetailHtml, /Registered buyer/);

		const diagramRes = await fetch(`${studio.url}/diagram`);
		assert.equal(diagramRes.status, 200);
		const diagramHtml = await diagramRes.text();
		assert.match(diagramHtml, /Diagram/);
		assert.match(diagramHtml, /2 entities/);
		assert.match(diagramHtml, /2 relations/);

		const generateRes = await fetch(`${studio.url}/generate`);
		assert.equal(generateRes.status, 200);
		const generateHtml = await generateRes.text();
		assert.match(generateHtml, /Templates/);
		assert.match(generateHtml, /entity-types/);
		assert.match(generateHtml, /client-widget/);
		assert.match(generateHtml, /type: tsx/);
		assert.match(generateHtml, /\/\/ Custom \{\{Identifier\}\} START/);
		assert.match(generateHtml, /\/\/ Custom \{\{Identifier\}\} END/);
		assert.match(generateHtml, /src\/models\/\{\{entity\.name\}\}\.ts/);
		assert.match(generateHtml, /Planned output/);
		assert.match(generateHtml, /product\.ts/);
		assert.match(generateHtml, /customer\.ts/);
		assert.match(generateHtml, /widget\.tsx/);
		assert.match(generateHtml, /Insert/);
	} finally {
		studio.close();
		await studio.closed;
	}
});

test("Studio /generate inspects protected regions, effective markers, and live merged preview", async (t) => {
	const base = tempDir(t);
	const registry = await startMockRegistry();
	t.after(() => registry.close());

	await registry.publish(
		{
			name: "thirdparty-plugin-client-regions",
			version: "1.0.0",
			firewake: {
				pluginVersion: 1,
				id: "client-regions",
				kind: "project-type",
				displayName: "Client Regions",
				commands: {
					new: {
						default: [[process.execPath, "-e", "process.exit(0)"]],
					},
				},
				customIdentifierStart: {
					tsx: "// Custom {{Identifier}} START",
				},
				customIdentifierEnd: {
					tsx: "// Custom {{Identifier}} END",
				},
				templates: [
					{
						id: "client-widget",
						scope: "workspace",
						type: "tsx",
						source: "templates/widget.tsx.hbs",
						output: "src/components/widget.tsx",
						description:
							"Client component with protected StateManagement region",
					},
				],
			},
		},
		{
			"templates/widget.tsx.hbs":
				'"use client";\nimport { useState } from "react";\nexport function Widget() {\n\t{{#customRegion "StateManagement"}}\n\tconst [filter, setFilter] = useState("");\n\t{{/customRegion}}\n\treturn <div>{filter}</div>;\n}\n',
		},
	);

	const created = await createWorkspace({
		name: "studio-regions",
		parentDirectory: base,
		type: "thirdparty-plugin-client-regions",
		registry: registry.url,
		noScaffold: true,
	});
	assert.equal(created.success, true, JSON.stringify(created, null, 2));
	const projectRoot = join(base, "studio-regions");

	mkdirSync(join(projectRoot, "src", "components"), { recursive: true });
	writeFileSync(
		join(projectRoot, "src/components/widget.tsx"),
		'"use client";\nexport function Widget() {\n\t// Custom StateManagement START\n\tconst [filter, setFilter] = useState("manual-studio-edit");\n\t// Custom StateManagement END\n}\n',
	);

	const port = await getFreePort();
	const studio = await startStudio({ projectRoot, port });

	try {
		const res = await fetch(`${studio.url}/generate`);
		assert.equal(res.status, 200);
		const html = await res.text();
		assert.match(html, /type: tsx/);
		assert.match(html, /\/\/ Custom \{\{Identifier\}\} START/);
		assert.match(html, /\/\/ Custom \{\{Identifier\}\} END/);
		assert.match(html, /Protected regions/);
		assert.match(html, /StateManagement/);
		assert.match(html, /Preserved/);
		assert.match(html, /\/\/ Custom StateManagement START/);
		assert.match(html, /\/\/ Custom StateManagement END/);
		assert.match(html, /manual-studio-edit/);
	} finally {
		studio.close();
		await studio.closed;
	}
});

test("Studio surfaces malformed firewake/package.json errors on Dashboard and /plugins", async (t) => {
	const base = tempDir(t);
	const created = await createWorkspace({
		name: "broken-pkg-demo",
		parentDirectory: base,
	});
	assert.equal(created.success, true);

	const projectRoot = join(base, "broken-pkg-demo");
	writeFileSync(
		join(projectRoot, "firewake", "package.json"),
		"{ invalid json",
	);
	mkdirSync(join(projectRoot, "firewake", "models"), { recursive: true });
	writeFileSync(
		join(projectRoot, "firewake", "models", "product.yaml"),
		"schemaVersion: 1\nname: wrong-name\nattributes:\n  id:\n    type: string\n",
	);

	const port = await getFreePort();
	const studio = await startStudio({ projectRoot, port });

	try {
		const homeRes = await fetch(`${studio.url}/`);
		assert.equal(homeRes.status, 200);
		const homeHtml = await homeRes.text();
		assert.match(homeHtml, /Invalid configuration/);

		const pluginsRes = await fetch(`${studio.url}/plugins`);
		assert.equal(pluginsRes.status, 200);
		const pluginsHtml = await pluginsRes.text();
		assert.match(pluginsHtml, /Plugin configuration could not be read/);
		assert.match(pluginsHtml, /Reload/);
		assert.doesNotMatch(
			pluginsHtml,
			/No plugins are configured in this workspace yet\./,
		);

		const modelsRes = await fetch(`${studio.url}/models`);
		assert.equal(modelsRes.status, 200);
		const modelsHtml = await modelsRes.text();
		assert.match(modelsHtml, /Model validation failed/);
		assert.match(modelsHtml, /firewake\/models\/product\.yaml/);
		assert.match(modelsHtml, /Reload models/);

		const diagramRes = await fetch(`${studio.url}/diagram`);
		assert.equal(diagramRes.status, 200);
		const diagramHtml = await diagramRes.text();
		assert.match(diagramHtml, /Model validation failed/);
		assert.match(diagramHtml, /firewake\/models\/product\.yaml/);
	} finally {
		studio.close();
		await studio.closed;
	}
});
