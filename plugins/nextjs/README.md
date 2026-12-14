# `@firewake/plugin-nextjs`

Official Next.js App Router project-type plugin for Firewake.

## Usage

Create a new Firewake workspace with Next.js:

```sh
firewake new my-app nextjs
```

Pass `--package-manager pnpm` to scaffold with `pnpm create next-app@15`, or `--no-scaffold` to create only the Firewake workspace configuration without running `create-next-app`.

## Configuration (`firewake/firewake.yaml`)

This plugin contributes project settings under `plugins.nextjs` in `firewake/firewake.yaml` (also editable on the **Project** page in Firewake Studio):

```yaml
schemaVersion: 1
name: my-app
type: "@firewake/plugin-nextjs"
plugins:
  nextjs:
    title: "My App"
    description: "Built with Next.js and Firewake"
```

- `title`: Default document title exported in `metadata.title` (falls back to the workspace `name` when unset).
- `description`: Optional metadata description exported in `metadata.description`.

## Generated files (`firewake generate`)

Running `firewake generate` (or **Generate** in Studio) writes directly into the Next.js application paths, replacing scaffold defaults where paths overlap:

- `src/app/layout.tsx` (`root-layout`): Next.js App Router root layout exporting `metadata` from `plugins.nextjs`.
- `src/models/<entity>.ts` (`entity-types`): TypeScript interface for each Firewake entity model.
- `src/models/index.ts` (`entity-index`): Barrel export for all generated entity interfaces.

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
