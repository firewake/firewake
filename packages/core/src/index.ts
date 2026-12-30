export type {
	CustomIdentifierConfig,
	CustomIdentifierSource,
	PluginConfigContract,
	PluginConfigField,
	ResolvedCustomIdentifiers,
} from "@firewake/sdk";
export {
	DEFAULT_CUSTOM_IDENTIFIER_END,
	DEFAULT_CUSTOM_IDENTIFIER_START,
	DEFAULT_IMAGE_ACCEPT,
	HEX_COLOR_PATTERN,
	isValidHexColor,
	resolveCustomIdentifiers,
} from "@firewake/sdk";
export {
	detectPackageManager,
	isSupportedPackageManager,
} from "./commands/package-manager";
export {
	isTrustedPluginPackage,
	type RunPluginCommandsOptions,
	type RunPluginCommandsResult,
	runPluginCommands,
	type TrustPromptCallback,
	type TrustPromptRequest,
} from "./commands/run";
export {
	type BuildWorkspaceTemplateContextResult,
	buildWorkspaceTemplateContext,
} from "./generate/context";
export {
	applyGenerationPlan,
	type GeneratedFileSummary,
	type GenerateWorkspaceOptions,
	type GenerateWorkspaceResult,
	generateWorkspace,
	type SuccessfulGenerationPlan,
} from "./generate/generate";
export {
	type GenerationIssue,
	type GenerationIssueCode,
	type GenerationWarning,
	type GenerationWarningCode,
	type PlanGenerationOptions,
	type PlanGenerationResult,
	type PlannedGeneratedFile,
	type PlannedTemplateSummary,
	planGeneration,
} from "./generate/plan";
export {
	type MergeProtectedRegionsResult,
	mergeProtectedRegions,
	type ParsedProtectedRegion,
	type ParseProtectedRegionsResult,
	type PlannedProtectedRegion,
	type ProtectedRegionIssue,
	type ProtectedRegionIssueCode,
	parseProtectedRegions,
} from "./generate/protected-regions";
export {
	type CreateModelIssue,
	type CreateModelIssueCode,
	type CreateModelOptions,
	type CreateModelResult,
	createModel,
} from "./models/create-model";
export {
	type DeleteModelIssue,
	type DeleteModelOptions,
	type DeleteModelResult,
	deleteModel,
} from "./models/delete-model";
export {
	type LoadedModel,
	type LoadModelsOptions,
	type LoadModelsResult,
	loadModels,
	type ModelIssue,
	type ModelIssueCode,
	type ModelSnapshotResult,
	type ModelsSnapshotResult,
	readModelSnapshot,
	readModelsSnapshot,
} from "./models/load-models";
export {
	type AttributeSchemaExtension,
	CORE_ATTRIBUTE_TYPES,
	CORE_RELATION_TYPES,
	type CoreAttributeType,
	type CoreRelationType,
	composeAttributeSchema,
	composeModelSchema,
	coreAttributeSchema,
	coreBaseAttributeShape,
	coreModelSchema,
	coreRelationSchema,
	type ModelAttribute,
	type ModelConfig,
	type ModelRelation,
	modelSchemaToJsonSchema,
	RELATION_ON_DELETE_ACTIONS,
	type RelationOnDeleteAction,
} from "./models/model.schema";
export {
	ATTRIBUTE_NAME_PATTERN,
	attributeNameSchema,
	ENTITY_NAME_PATTERN,
	type EntityNameValidationFailure,
	type EntityNameValidationResult,
	entityNameSchema,
	validateEntityName,
} from "./models/model-name";
export {
	MODEL_FILE_EXTENSION,
	modelFilePath,
	WORKSPACE_MODELS_DIR_NAME,
	workspaceModelsDirectory,
} from "./models/model-paths";
export {
	type ModelPatchOperation,
	type RemoveModelAttributeOptions,
	type RemoveModelRelationOptions,
	removeModelAttribute,
	removeModelRelation,
	type SetModelDescriptionOptions,
	setModelDescription,
	type UpdateModelIssue,
	type UpdateModelOptions,
	type UpdateModelResult,
	type UpsertModelAttributeOptions,
	type UpsertModelRelationOptions,
	updateModel,
	upsertModelAttribute,
	upsertModelRelation,
} from "./models/update-model";
export {
	EXPECTED_INVERSE_TYPE,
	findIncomingRelations,
	type IncomingRelation,
	type RelationGraphValidationResult,
	validateModelRelations,
} from "./models/validate-relations";
export { MAX_PLUGIN_IMAGE_BYTES } from "./plugin-limits";
export {
	type AddPluginOptions,
	type AddPluginResult,
	addPlugin,
	type InstallPluginsOptions,
	type InstallPluginsResult,
	installPlugins,
	type ListPluginsResult,
	listPlugins,
	type PluginOperationIssue,
	type PluginOperationIssueCode,
	type RemovePluginOptions,
	type RemovePluginResult,
	removePlugin,
	type UpdatedPluginSummary,
	type UpdatePluginOptions,
	type UpdatePluginResult,
	updatePlugin,
	type WorkspacePluginEntry,
} from "./plugins/operations";
export {
	BUILTIN_PLUGIN_SHORTHANDS,
	type ResolvedPluginSpec,
	type ResolvePluginSpecResult,
	resolvePluginSpec,
} from "./plugins/resolve-spec";
export {
	findInstalledPluginById,
	type InstalledPluginEntry,
	type InvalidPluginEntry,
	type MissingPluginEntry,
	type PluginScanResult,
	type ScannedPluginEntry,
	scanInstalledPlugins,
} from "./plugins/scan-plugins";
export type {
	CreateWorkspaceIssue,
	CreateWorkspaceIssueCode,
	CreateWorkspaceOptions,
	CreateWorkspaceResult,
	CreateWorkspaceStage,
} from "./workspace/create-workspace";
export { createWorkspace } from "./workspace/create-workspace";
export type {
	LoadedWorkspace,
	LoadWorkspaceResult,
	WorkspaceIssue,
	WorkspaceIssueCode,
	WorkspaceSnapshotResult,
} from "./workspace/load-workspace";
export {
	loadWorkspace,
	readWorkspaceSnapshot,
} from "./workspace/load-workspace";
export {
	bytesToImageDataUrl,
	type ClearWorkspacePluginImageAssetOptions,
	type ClearWorkspacePluginImageAssetResult,
	clearWorkspacePluginImageAsset,
	imageMimeTypeForExtension,
	type PluginImagePreview,
	readWorkspacePluginImagePreviews,
	type SaveWorkspacePluginImageAssetOptions,
	type SaveWorkspacePluginImageAssetResult,
	saveWorkspacePluginImageAsset,
} from "./workspace/plugin-assets";
export {
	allowedImageExtensions,
	buildPluginConfigPatch,
	derivePublicAssetUrl,
	isAllowedImageExtension,
	type PluginConfigPatchIssue,
	type PluginConfigResolveWarning,
	type ResolvedPluginConfigValues,
	renderImageOutputPath,
	resolvePluginConfigValues,
} from "./workspace/plugin-config";
export {
	type UpdateWorkspaceIssue,
	type UpdateWorkspaceNameOptions,
	type UpdateWorkspaceNameResult,
	type UpdateWorkspaceOptions,
	type UpdateWorkspacePluginConfigOptions,
	type UpdateWorkspacePluginConfigResult,
	type UpdateWorkspaceResult,
	updateWorkspace,
	updateWorkspaceName,
	updateWorkspacePluginConfig,
	type WorkspacePatchOperation,
} from "./workspace/update-workspace";
export {
	type WorkspaceConfig,
	type WorkspacePluginConfigValue,
	type WorkspacePluginConfigValues,
	type WorkspacePluginsConfig,
	workspaceSchema,
	workspaceTypeSchema,
} from "./workspace/workspace.schema";

export {
	validateWorkspaceName,
	workspaceNameSchema,
} from "./workspace/workspace-name";
export {
	WORKSPACE_ASSETS_DIR_NAME,
	WORKSPACE_CONFIG_FILE_NAME,
	WORKSPACE_DIRECTORY_NAME,
	WORKSPACE_GITIGNORE_FILE_NAME,
	WORKSPACE_NODE_MODULES_DIR_NAME,
	WORKSPACE_PACKAGE_JSON_FILE_NAME,
	WORKSPACE_PACKAGE_LOCK_FILE_NAME,
	workspaceAssetsDirectory,
	workspaceConfigDirectory,
	workspaceConfigPath,
	workspaceGitignorePath,
	workspaceNodeModulesDirectory,
	workspacePackageJsonPath,
	workspacePackageLockPath,
	workspacePluginAssetsDirectory,
} from "./workspace/workspace-paths";

export type { YamlIssue, YamlResult } from "./yaml/parse-yaml";
export type { YamlPatchOperation } from "./yaml/update-yaml-file";
