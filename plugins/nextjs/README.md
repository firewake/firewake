# `@firewake/plugin-nextjs`

Official Next.js App Router project-type plugin for Firewake.

## Usage

Create a new Firewake workspace with Next.js:

```sh
firewake new my-app nextjs
```

Pass `--package-manager pnpm` to scaffold with `pnpm create next-app@15`, or `--no-scaffold` to create only the Firewake workspace configuration without running `create-next-app`.

## Commands

Declared directly in `package.json#firewake.commands.new`:

- `default`: Runs `npx --yes create-next-app@15 {{projectName}} --ts --eslint --app --src-dir --use-npm --yes`.
- `pnpm`: Runs `pnpm create next-app@15 {{projectName}} --ts --eslint --app --src-dir --use-pnpm --yes`.

## Verification

From the repository root:

```sh
pnpm --filter @firewake/plugin-nextjs check
```

For local testing through a local npm registry (Verdaccio) or authoring new plugins, see [docs/plugins/authoring.md](../../docs/plugins/authoring.md).
