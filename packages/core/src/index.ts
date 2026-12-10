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
	type UpdateWorkspaceIssue,
	type UpdateWorkspaceNameOptions,
	type UpdateWorkspaceNameResult,
	type UpdateWorkspaceOptions,
	type UpdateWorkspaceResult,
	updateWorkspace,
	updateWorkspaceName,
	type WorkspacePatchOperation,
} from "./workspace/update-workspace";
export {
	type WorkspaceConfig,
	workspaceSchema,
	workspaceTypeSchema,
} from "./workspace/workspace.schema";

export {
	validateWorkspaceName,
	workspaceNameSchema,
} from "./workspace/workspace-name";
export {
	WORKSPACE_CONFIG_FILE_NAME,
	WORKSPACE_DIRECTORY_NAME,
	WORKSPACE_GITIGNORE_FILE_NAME,
	WORKSPACE_NODE_MODULES_DIR_NAME,
	WORKSPACE_PACKAGE_JSON_FILE_NAME,
	WORKSPACE_PACKAGE_LOCK_FILE_NAME,
	workspaceConfigDirectory,
	workspaceConfigPath,
	workspaceGitignorePath,
	workspaceNodeModulesDirectory,
	workspacePackageJsonPath,
	workspacePackageLockPath,
} from "./workspace/workspace-paths";

export type { YamlIssue, YamlResult } from "./yaml/parse-yaml";
