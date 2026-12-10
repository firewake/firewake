# `@firewake/sdk`

Plugin contract, command rendering, and authoring utilities for Firewake.

This package is a pure library with no CLI binary of its own. The `firewake` CLI exposes plugin authoring commands (`firewake plugin create` and `firewake plugin check`) built on top of this package.

## Exports

- **Contract:** `PLUGIN_VERSION`, `PLUGIN_KINDS`, `SUPPORTED_PACKAGE_MANAGERS`, `COMMAND_CONTEXT_KEYS`, `firewakePluginBlockSchema`, `pluginPackageJsonSchema`, `parsePluginPackageJson`, `readPluginPackage`
- **Command rendering:** `resolveNewCommands`, `renderPluginCommands`, `formatCommandForDisplay`
- **Authoring utilities:** `checkPlugin`, `createPluginScaffold`

## Development

From the repository root:

```sh
pnpm --filter @firewake/sdk build
pnpm --filter @firewake/sdk typecheck
pnpm --filter @firewake/sdk test
```
