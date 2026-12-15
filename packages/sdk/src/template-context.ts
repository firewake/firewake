export const TEMPLATE_SCOPES = ["workspace", "entity"] as const;
export type TemplateScope = (typeof TEMPLATE_SCOPES)[number];

export type TemplatePluginConfigValue = string | null;
export type TemplatePluginConfigValues = Readonly<
	Record<string, TemplatePluginConfigValue>
>;
export type TemplatePluginConfigMap = Readonly<
	Record<string, TemplatePluginConfigValues>
>;

export interface TemplateWorkspaceContext {
	name: string;
	schemaVersion: number;
	type: string | null;
	plugins: TemplatePluginConfigMap;
}

export interface TemplateAttributeContext {
	name: string;
	type: string;
	required: boolean;
	unique: boolean;
	description: string | null;
	values: readonly string[] | null;
	default: string | number | boolean | null;
}

export interface TemplateRelationContext {
	name: string;
	type: string;
	target: string;
	required: boolean;
	inverse: string | null;
	onDelete: string | null;
	through: string | null;
	description: string | null;
}

export interface TemplateEntityContext {
	name: string;
	description: string | null;
	attributes: readonly TemplateAttributeContext[];
	relations: readonly TemplateRelationContext[];
	relationTargets: readonly string[];
}

export interface WorkspaceTemplateContext {
	workspace: TemplateWorkspaceContext;
	entities: readonly TemplateEntityContext[];
}

export interface EntityTemplateContext extends WorkspaceTemplateContext {
	entity: TemplateEntityContext;
}

export type TemplateRenderContext =
	| WorkspaceTemplateContext
	| EntityTemplateContext;
