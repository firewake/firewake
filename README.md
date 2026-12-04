# firewake

firewake is a toolkit for declaring and validating project workspaces, with a longer-term goal of model-driven code generation and reusable plugins.

The project is early. Expect breaking changes while `schemaVersion: 1` is established.

## Packages

| Package                             | Description                         |
| ----------------------------------- | ----------------------------------- |
| [`@firewake/core`](./packages/core) | Library for workspace configuration |
| [`firewake`](./packages/cli)        | Command-line interface              |
| [`@firewake/studio`](./apps/studio) | Local browser interface             |

## Getting started

You need Node.js 24 (`>=24.11.0 <25`) and the `firewake` CLI on your PATH.
Create a workspace and open it in Studio with the following commands:

```sh
firewake new mybakery
```
```sh
cd mybakery
```
```sh
firewake studio
```

Studio opens at `http://127.0.0.1:54321`, where you can check validation and edit
the workspace name. Studio is included with the CLI; there is nothing else to
build or install in your project. See the [Studio README](./apps/studio/README.md)
for options and the roadmap.

## Quality checks

When working on Firewake itself, use pnpm 12.21.0. From the repository root, run:

```sh
pnpm install
```
```sh
pnpm lint:ci
```
```sh
pnpm build
```
```sh
pnpm typecheck
```

CI runs the same checks and verifies that the built CLI starts with `--help`.

## Workspace layout

A workspace always has its configuration at:

```text
<workspace-root>/firewake/firewake.yaml
```

`firewake validate` and `loadWorkspace(directory)` validate only the directory provided. They do not search parent or child directories for a workspace configuration.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for supported tooling, local checks, and pull request expectations.

## Website

https://firewake.dev
