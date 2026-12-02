# firewake

firewake is a toolkit for declaring and validating project workspaces, with a longer-term goal of model-driven code generation and reusable plugins.

The project is early. Expect breaking changes while `schemaVersion: 1` is established.

## Packages

| Package                             | Description                         |
| ----------------------------------- | ----------------------------------- |
| [`@firewake/core`](./packages/core) | Library for workspace configuration |
| [`firewake`](./packages/cli)        | Command-line interface              |

## Requirements

- Node.js 24 (`>=24.11.0 <25`)
- pnpm 12.21.0

## Getting started

```sh
pnpm install
pnpm build
```

Run the complete local quality gate with:

```sh
pnpm lint:ci
pnpm build
pnpm typecheck
pnpm test
```

`pnpm test` includes Core unit tests and CLI integration tests. Linux CI runs that full gate; Windows CI runs `pnpm build`, `pnpm test`, and a `run.cmd --help` smoke check.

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
