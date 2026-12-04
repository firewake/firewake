# `@firewake/core`

Core library for firewake workspace configuration.

Use it when you need to resolve a project’s `firewake/firewake.yaml`, check that the config is well-formed, and work with the resulting workspace model in code.

## Features

- Create a new workspace directory with `firewake/firewake.yaml`
- Resolve workspace config from an explicit project directory
- Validate config structure and required fields
- Typed workspace result for successful loads
- Clear issue list when the file is missing, unreadable, or invalid
- Read a workspace with `readWorkspaceSnapshot` and pass its revision to
  `updateWorkspaceName` to save a new name without renaming the directory.

## Workspace contract

The workspace configuration path is always `<workspace-root>/firewake/firewake.yaml`.
`loadWorkspace(directory)` validates exactly that location; it does not search parent or child directories.

`schemaVersion: 1` is strict: unknown fields are rejected. Workspace names must be valid new npm package names and must also be safe as a Windows directory name. `createWorkspace` trims the CLI-style input name before validating it; YAML configuration is never normalized silently.

## Install

The CLI and Studio use this package via `workspace:*`. It is not published to npm.

## Development

From the repository root:

```sh
pnpm --filter @firewake/core typecheck
```
```sh
pnpm --filter @firewake/core build
```
