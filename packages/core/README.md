# `@firewake/core`

Core library for firewake workspace configuration and plugin management.

Use it when you need to resolve a project's `firewake/firewake.yaml`, validate config structure, apply comment-preserving YAML updates, or manage workspace plugins.

## Features

- Create a new workspace directory with `firewake/firewake.yaml` (plain or with a `project-type` plugin and its `commands/new.hbs` scaffold)
- Resolve workspace config from an explicit project directory and verify that a configured `type` is declared in `firewake/package.json` (`PLUGIN_NOT_DECLARED`)
- Validate config structure and required fields
- Clear issue list with stable codes when files are missing, unreadable, or invalid
- Read a workspace with `readWorkspaceSnapshot` and apply validated patches with `updateWorkspace` (and `updateWorkspaceName` as a convenience wrapper)
- Manage entity models under `firewake/models/*.yaml` (`loadModels`, `readModelsSnapshot`, `readModelSnapshot`, `createModel`, `updateModel`, `deleteModel`) with strict Zod validation, comment-preserving patches, `composeModelSchema(extensions)` for future plugin attribute extensions, and `modelSchemaToJsonSchema()` via Zod 4
- Manage workspace plugins in `firewake/package.json` (`listPlugins`, `addPlugin`, `removePlugin`, `updatePlugin`, `installPlugins`) with lockfile protection (`TOOLING_BUSY`) and `--ignore-scripts`
- Browser UI constants (`HEX_COLOR_PATTERN`, `DEFAULT_IMAGE_ACCEPT`, `isValidHexColor`, `MAX_PLUGIN_IMAGE_BYTES`) from `@firewake/core/browser`

## Workspace contract

The workspace configuration path is always `<workspace-root>/firewake/firewake.yaml`.
`loadWorkspace(directory)` validates exactly that location; it does not search parent or child directories.

`schemaVersion: 1` is strict: unknown fields are rejected. Workspace names must be valid new npm package names and must also be safe as a Windows directory name. The optional `type` field must be a valid npm package name matching an entry in `firewake/package.json`, and is immutable after workspace creation. `createWorkspace` trims the CLI-style input name before validating it; YAML configuration is never normalized silently.

## Entity models contract

Entity models live as one YAML file per entity at `<workspace-root>/firewake/models/<name>.yaml`, where `<name>` is lowercase kebab-case and must match the `name` field inside the file (`NAME_MISMATCH`). A missing or empty `models/` directory is valid (0 models).

```yaml
schemaVersion: 1
name: product
description: Catalog item
attributes:
  id:
    type: string
    required: true
    unique: true
  status:
    type: enum
    values:
      - draft
      - published
```

Core attribute types are `string`, `number`, `boolean`, `date`, `enum` (requires non-empty unique `values`), and `json`. Optional base fields are `required`, `unique`, `description`, and scalar `default`. Attribute schemas are strict; plugins extend attribute fields by contributing Zod object schemas composed through `composeModelSchema(extensions)` and exported for editor linting via `modelSchemaToJsonSchema(schema)`.

## Install

Requires Node.js 24 (`>=24.11.0 <25`). The CLI and Studio depend on this package;
install it directly when you embed Firewake workspace logic in your own tooling.

```sh
npm install @firewake/core
```

```ts
import { loadWorkspace } from "@firewake/core";

const result = await loadWorkspace(process.cwd());
```

## Development

From the repository root:

```sh
pnpm --filter @firewake/core typecheck
```
```sh
pnpm --filter @firewake/core build
```
```sh
pnpm --filter @firewake/core test
```
