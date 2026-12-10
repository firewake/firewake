# `@firewake/core`

Core library for firewake workspace configuration and plugin management.

Use it when you need to resolve a project's `firewake/firewake.yaml`, validate config structure, apply comment-preserving YAML updates, or manage workspace plugins.

## Features

- Create a new workspace directory with `firewake/firewake.yaml` (plain or with a `project-type` plugin and its `commands/new.hbs` scaffold)
- Resolve workspace config from an explicit project directory and verify that a configured `type` is declared in `firewake/package.json` (`PLUGIN_NOT_DECLARED`)
- Validate config structure and required fields
- Clear issue list with stable codes when files are missing, unreadable, or invalid
- Read a workspace with `readWorkspaceSnapshot` and apply validated patches with `updateWorkspace` (and `updateWorkspaceName` as a convenience wrapper)
- Manage workspace plugins in `firewake/package.json` (`listPlugins`, `addPlugin`, `removePlugin`, `updatePlugin`, `installPlugins`) with lockfile protection (`TOOLING_BUSY`) and `--ignore-scripts`

## Workspace contract

The workspace configuration path is always `<workspace-root>/firewake/firewake.yaml`.
`loadWorkspace(directory)` validates exactly that location; it does not search parent or child directories.

`schemaVersion: 1` is strict: unknown fields are rejected. Workspace names must be valid new npm package names and must also be safe as a Windows directory name. The optional `type` field must be a valid npm package name matching an entry in `firewake/package.json`, and is immutable after workspace creation. `createWorkspace` trims the CLI-style input name before validating it; YAML configuration is never normalized silently.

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
```sh
pnpm --filter @firewake/core test
```
