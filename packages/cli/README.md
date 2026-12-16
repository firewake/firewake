# firewake

CLI for working with firewake workspaces and authoring Firewake plugins.

## Install

Requires Node.js 24 (`>=24.11.0 <25`).

```sh
npm install -g @firewake/cli
```

```sh
npx @firewake/cli --help
```

The package name is `@firewake/cli`; the installed binary is still `firewake`.

## Commands

### `firewake new <name> [type]`

Creates a new project directory with `firewake/firewake.yaml` inside. Optionally accepts a project-type plugin as a positional argument or via `--type`/`-t` (built-in shorthand like `nextjs` or an npm package name).

```sh
firewake new my-app
firewake new my-app nextjs
firewake new my-app --type @firewake/plugin-nextjs --package-manager pnpm
firewake new my-app --type nextjs --no-scaffold
```

Flags:

- `--type, -t <spec>`: Project-type plugin specification (mutually exclusive with positional `[type]`).
- `--package-manager <npm|pnpm|yarn|bun>`: Selects which `firewake.commands.new` variant to render.
- `--yes, -y`: Trust non-`@firewake/*` plugins to execute scaffold commands without prompting.
- `--no-scaffold`: Install the plugin and record `type` without executing its `new` command.

### `firewake validate`

Checks that the current directory has a valid firewake workspace configuration (`firewake/firewake.yaml`), verifies any configured `type` is declared in `firewake/package.json`, and validates all entity models under `firewake/models/*.yaml`.

```sh
firewake validate
```

Exits with an error and prints issues if validation fails; prints a short success message including the entity model count when the workspace is valid.

The command validates only `./firewake/firewake.yaml` and `./firewake/models/*.yaml`; it does not search parent directories. Expected errors use stable issue codes such as `FILE_NOT_FOUND`, `INVALID_SCHEMA`, `NAME_MISMATCH`, and `PLUGIN_NOT_DECLARED`. Unexpected runtime failures use `UNEXPECTED_ERROR`.

### `firewake generate`

Renders Handlebars templates declared by installed plugins (and copies configured assets such as logos) into the workspace. Entity-scoped templates require at least one model under `firewake/models/`.

```sh
firewake generate
```

Run this after changing plugin config in `firewake/firewake.yaml` or entity models, or after installing a plugin that ships templates.

### `firewake model create <name>`

Creates a starter entity model YAML file at `firewake/models/<name>.yaml` inside an existing workspace. Entity names must be lowercase kebab-case.

```sh
firewake model create product
firewake model create blog-post --description "Published article"
```

### `firewake install`

Restores plugins declared in `firewake/package.json` using the committed lockfile (`npm ci --ignore-scripts`).

```sh
firewake install
```

### `firewake plugin list`

Lists all plugins configured in `firewake/package.json` with their version, role (`project-type` or `integration`), and local installation status.

### `firewake plugin add <spec>`

Installs an `integration` plugin into the current workspace. Project-type plugins cannot be added to an existing workspace (`PROJECT_TYPE_IMMUTABLE`).

### `firewake plugin remove <plugin>`

Removes an `integration` plugin by package name or plugin id. The active `project-type` plugin cannot be removed (`PROJECT_TYPE_IMMUTABLE`).

### `firewake plugin update [plugin] [--to <spec>]`

Updates one or all configured plugins (including the active project-type plugin) to newer versions of the same package, pinned to exact versions.

### `firewake plugin create <dir>` (Authoring)

Scaffolds a new Firewake plugin package outside a workspace (`package.json` with `firewake` metadata and `commands.new.default` for `project-type`, plus `README.md`).

```sh
firewake plugin create ./my-plugin --name firewake-plugin-astro --id astro
```

### `firewake plugin check [dir]` (Authoring)

Validates a plugin package's `firewake` contract and dry-renders its `firewake.commands.new` variants against sample values. Does not execute any commands.

```sh
firewake plugin check ./plugins/nextjs
```

### `firewake studio`

Opens the current workspace in [Firewake Studio](../../apps/studio/README.md)
at `http://127.0.0.1:54321`. Inspect validation, edit the workspace name,
or manage workspace plugins. Ctrl+C stops the server.

```sh
firewake studio --port 54322 --no-open
```

`firewake ui` is an alias with the same flags. Like `validate`, this command
does not search parent directories.

## Development

From the monorepo root:

```sh
pnpm install
```
```sh
pnpm build
```

Run the built production CLI from this package:

```sh
node bin/run.js --help
```
```sh
node bin/run.js new my-app
```

On Windows, use `bin\run.cmd --help`. For local source development, use `node bin/dev.js --help`.

```sh
pnpm exec turbo run build typecheck test --filter=@firewake/cli
```
