import type {
	PluginPackageInfo,
	TemplateAttributeContext,
	TemplateEntityContext,
	TemplatePluginConfigValues,
	TemplateRelationContext,
	WorkspaceTemplateContext,
} from "@firewake/sdk";

import type { LoadedModel } from "../models/load-models";
import type { LoadedWorkspace } from "../workspace/load-workspace";
import { resolvePluginConfigValues } from "../workspace/plugin-config";

function mapEntityContext(model: LoadedModel): TemplateEntityContext {
	const attributes: TemplateAttributeContext[] = Object.entries(
		model.config.attributes,
	)
		.sort(([left], [right]) => left.localeCompare(right, "en"))
		.map(([name, attribute]) => ({
			name,
			type: attribute.type,
			required: attribute.required ?? false,
			unique: attribute.unique ?? false,
			description: attribute.description ?? null,
			values: attribute.type === "enum" ? [...attribute.values] : null,
			default:
				"default" in attribute && attribute.default !== undefined
					? attribute.default
					: null,
		}));

	const relations: TemplateRelationContext[] = Object.entries(
		model.config.relations ?? {},
	)
		.sort(([left], [right]) => left.localeCompare(right, "en"))
		.map(([name, relation]) => ({
			name,
			type: relation.type,
			target: relation.target,
			required: "required" in relation ? (relation.required ?? false) : false,
			inverse: relation.inverse ?? null,
			onDelete: "onDelete" in relation ? (relation.onDelete ?? null) : null,
			through: "through" in relation ? (relation.through ?? null) : null,
			description: relation.description ?? null,
		}));

	const relationTargets = Array.from(
		new Set(
			relations
				.map((relation) => relation.target)
				.filter((target) => target !== model.name),
		),
	).sort((left, right) => left.localeCompare(right, "en"));

	return {
		name: model.name,
		description: model.config.description ?? null,
		attributes,
		relations,
		relationTargets,
	};
}

function mapPluginsContext(
	workspace: LoadedWorkspace,
	plugins: readonly PluginPackageInfo[],
): Record<string, TemplatePluginConfigValues> {
	const configuredPlugins = workspace.config.plugins ?? {};
	const result: Record<string, TemplatePluginConfigValues> = {};

	for (const plugin of plugins) {
		const fields = plugin.manifest.config?.fields;
		if (fields === undefined || fields.length === 0) continue;

		result[plugin.manifest.id] = resolvePluginConfigValues(
			fields,
			configuredPlugins[plugin.manifest.id],
		);
	}

	return result;
}

export function buildWorkspaceTemplateContext(
	workspace: LoadedWorkspace,
	models: readonly LoadedModel[],
	plugins: readonly PluginPackageInfo[] = [],
): WorkspaceTemplateContext {
	const entities = [...models]
		.sort((left, right) => left.name.localeCompare(right.name, "en"))
		.map(mapEntityContext);

	return {
		workspace: {
			name: workspace.config.name,
			schemaVersion: workspace.config.schemaVersion,
			type: workspace.config.type ?? null,
			plugins: mapPluginsContext(workspace, plugins),
		},
		entities,
	};
}
