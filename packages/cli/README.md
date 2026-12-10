# firewake

CLI for working with firewake workspaces and authoring Firewake plugins.

## Install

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

Checks that the current directory has a valid firewake workspace configuration (`firewake/firewake.yaml`) and, if `type` is set, verifies it is declared in `firewake/package.json`.

```sh
firewake validate
```

Exits with an error and prints issues if validation fails; prints a short success message when the workspace is valid.

The command validates only `./firewake/firewake.yaml`; it does not search parent directories. Expected errors use stable issue codes such as `FILE_NOT_FOUND`, `INVALID_SCHEMA`, and `PLUGIN_NOT_DECLARED`. Unexpected runtime failures use `UNEXPECTED_ERROR`.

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
pnpm exec turbo run build typecheck test --filter=firewake
```
