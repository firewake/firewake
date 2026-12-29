# `@firewake/sdk`

Plugin contract, command rendering, and authoring utilities for Firewake.

This package is a pure library with no CLI binary of its own. Use it when you
author or validate Firewake plugins in TypeScript, or when you need the shared
plugin contract schemas. The `firewake` CLI exposes authoring commands
(`firewake plugin create` and `firewake plugin check`) built on top of this
package. Prefer `@firewake/core` when you need workspace YAML, models, or
plugin install operations.

## Install

Requires Node.js 24 (`>=24.11.0 <25`).

```sh
npm install @firewake/sdk
```

## Example

```ts
import { checkPlugin } from "@firewake/sdk";

const result = await checkPlugin("./my-plugin");
if (!result.success) {
	console.error(result.issues);
}
```

## Exports

- **Contract:** `PLUGIN_VERSION`, `PLUGIN_KINDS`, `SUPPORTED_PACKAGE_MANAGERS`, `COMMAND_CONTEXT_KEYS`, `firewakePluginBlockSchema`, `pluginPackageJsonSchema`, `parsePluginPackageJson`, `readPluginPackage`
- **Constants:** `HEX_COLOR_PATTERN`, `DEFAULT_IMAGE_ACCEPT`, `isValidHexColor` from `@firewake/sdk` or the Node-free entry `@firewake/sdk/constants`
- **Command rendering:** `resolveNewCommands`, `renderPluginCommands`, `formatCommandForDisplay`
- **Authoring utilities:** `checkPlugin`, `createPluginScaffold`

## Development

From the repository root:

```sh
pnpm --filter @firewake/sdk build
pnpm --filter @firewake/sdk typecheck
pnpm --filter @firewake/sdk test
```
