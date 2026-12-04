# firewake

CLI for working with firewake workspaces.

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

### `firewake new <name>`

Creates a new project directory with `firewake/firewake.yaml` inside.

```sh
firewake new my-app
```

### `firewake validate`

Checks that the current directory has a valid firewake workspace configuration (`firewake/firewake.yaml`).

```sh
firewake validate
```

Exits with an error and prints issues if validation fails; prints a short success message when the workspace is valid.

The command validates only `./firewake/firewake.yaml`; it does not search parent directories. Expected workspace errors are shown with stable issue codes such as `FILE_NOT_FOUND` and `INVALID_SCHEMA`. Unexpected runtime failures use `UNEXPECTED_ERROR`.

### `firewake studio`

Opens the current workspace in [Firewake Studio](../../apps/studio/README.md)
at `http://127.0.0.1:54321`. Inspect validation or edit the workspace name
without renaming its directory. Ctrl+C stops the server.

```sh
firewake studio --port 54322 --no-open
```

`firewake ui` is an alias with the same flags. Like `validate`, this command
does not search parent directories. Studio can show validation errors for an
invalid config; fix the YAML and reload before editing the name.

## Development

From the monorepo root:

```sh
pnpm exec turbo run build typecheck --filter=firewake
```
