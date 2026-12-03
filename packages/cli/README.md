# firewake

CLI for working with firewake workspaces.

## Install

From the monorepo root:

```sh
pnpm install
pnpm build
```

Run the built production CLI from this package:

```sh
node bin/run.js --help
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

## Development

Command tests run in-process (via `@oclif/test`) against the built `dist/` output, and a few smoke tests spawn the real `bin/run.js`. Both need a build first. From the monorepo root:

```sh
pnpm --filter firewake build
pnpm --filter firewake typecheck
pnpm --filter firewake test
```

Or run the full Turbo gate with `pnpm test` (builds dependencies first).
