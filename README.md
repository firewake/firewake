# firewake

firewake is a toolkit for declaring and validating project workspaces, with a longer-term goal of model-driven code generation and reusable plugins.

The project is early. Expect breaking changes while `schemaVersion: 1` is established.

## Packages

| Package                                       | Description                                                        |
| --------------------------------------------- | ------------------------------------------------------------------ |
| [`@firewake/sdk`](./packages/sdk)             | Plugin contract, command template rendering, and authoring helpers |
| [`@firewake/core`](./packages/core)           | Library for workspace configuration and plugin operations          |
| [`@firewake/cli`](./packages/cli)             | Command-line interface (`firewake` binary)                         |
| [`@firewake/studio`](./apps/studio)           | Local browser interface                                            |
| [`@firewake/plugin-nextjs`](./plugins/nextjs) | Official Next.js project-type plugin                               |

## Install

You need Node.js 24 (`>=24.11.0 <25`).

Install the CLI globally:

```sh
npm install -g @firewake/cli
```

Or run it without a global install:

```sh
npx @firewake/cli --help
```

After install, the `firewake` command is on your `PATH`.

## Getting started

Create a workspace (optionally with a project-type plugin) and open it in Studio:

```sh
firewake new mybakery
```
```sh
firewake new mybakery nextjs
```
```sh
cd mybakery
```
```sh
firewake studio
```

Studio opens at `http://127.0.0.1:54321`, where you can check validation, edit
the workspace name, and manage workspace plugins. Studio is included with the CLI;
there is nothing else to build or install in your project. See the
[Studio README](./apps/studio/README.md) for options and the roadmap.

After configuring plugins and entity models, generate project files with:

```sh
firewake generate
```

## Developing plugins

Firewake plugins are declarative npm packages (`project-type` or `integration`) whose metadata and scaffold commands live directly in `package.json#firewake`. You can scaffold and validate a plugin in seconds:

```sh
# 1. Scaffold a new plugin package (outside a workspace)
firewake plugin create ./my-plugin --name firewake-plugin-astro --id astro

# 2. Validate package.json#firewake and command placeholders without executing anything
firewake plugin check ./my-plugin
```

To test end-to-end before publishing to npmjs.org, publish to a local Verdaccio registry (`http://localhost:4873`) and run `firewake new my-app --type firewake-plugin-astro` (or `firewake plugin add <package>` for integrations).

See the full [Plugin Authoring & Local Testing Guide](./docs/plugins/authoring.md) for the complete developer workflow, command schema, local Verdaccio testing, publishing checklist, and troubleshooting.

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
```sh
pnpm test
```
```sh
pnpm check
```

CI runs the same checks and verifies that the built CLI starts with `--help`.

## Workspace layout

A workspace always has its configuration at:

```text
<workspace-root>/firewake/firewake.yaml
<workspace-root>/firewake/models/<entity>.yaml   # optional entity models
```

Create a starter entity model with `firewake model create <name>` and inspect or edit models in `firewake studio` under **Models**.

When plugins are used, their npm dependencies live in `<workspace-root>/firewake/package.json`
with a lockfile (`firewake/package-lock.json`) and a gitignored `firewake/node_modules/`.
Collaborators restore them with `firewake install`.

`firewake validate` validates `firewake/firewake.yaml` and all entity models under `firewake/models/` in the directory provided. It does not search parent or child directories for a workspace configuration.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for supported tooling, local checks, releases, and pull request expectations.

## Website

https://firewake.dev
