# `@firewake/plugin-nextjs`

Official Next.js App Router project-type plugin for Firewake.

Requires the [`@firewake/cli`](https://www.npmjs.com/package/@firewake/cli) package (`npm install -g @firewake/cli`). The installed binary is `firewake`. The `nextjs` shorthand resolves to this plugin on npm.

## Usage

Create a new Firewake workspace with Next.js:

```sh
firewake new my-app nextjs
```

Pass `--package-manager pnpm` to scaffold with `pnpm create next-app@15`, or `--no-scaffold` to create only the Firewake workspace configuration without running `create-next-app`.

## Configuration (`firewake/firewake.yaml`)

This plugin contributes branding and project settings under `plugins.nextjs` in `firewake/firewake.yaml` (editable on the **Project** page in Firewake Studio):

```yaml
schemaVersion: 1
name: my-app
type: "@firewake/plugin-nextjs"
plugins:
  nextjs:
    title: "My App"
    description: "Built with Next.js and Firewake"
    logo: "firewake/assets/nextjs/logo.svg"
    favicon: "firewake/assets/nextjs/favicon.png"
    primaryColor: "#e25822"
    primaryForeground: "#ffffff"
```

- `title`: Default document title exported in `metadata.title` and rendered in the navbar/hero (falls back to the workspace `name` when unset).
- `description`: Optional metadata description and homepage lead copy.
- `logo`: Brand logo image. Uploads from Studio are stored under `firewake/assets/nextjs/logo.<ext>` and copied to `public/brand/logo.<ext>` on every `firewake generate`. When unset, the bundled Firewake default emblem is copied instead.
- `favicon`: App Router icon (`.svg` / `.png` / `.ico`) stored under `firewake/assets/nextjs/favicon.<ext>` and copied to `src/app/icon.<ext>` on every `firewake generate` (falls back to the bundled Firewake default icon). Generate also removes a leftover scaffold `src/app/favicon.ico`.
- `primaryColor`: Hex brand accent color written to `--primary` in `src/app/globals.css` (defaults to `#e25822`). Invalid hand-edited values fall back to the default during generate with a warning.
- `primaryForeground`: Hex foreground color for primary buttons/accents written to `--primary-foreground` (defaults to `#ffffff`).

Both `firewake/assets/` source files and generated app files (`public/brand/`, `src/app/icon.*`, `src/app/globals.css`, etc.) are meant to be committed normally so cloned repositories build immediately without missing artifacts.

## Generated files (`firewake generate`)

Running `firewake generate` (or **Generate** in Studio) writes directly into the Next.js application paths, replacing scaffold defaults where paths overlap:

- `public/brand/logo.<ext>` (`asset:logo`): Brand logo copied from `firewake/assets/nextjs/` or the plugin default.
- `src/app/icon.<ext>` (`asset:favicon`): Next.js App Router icon copied from `firewake/assets/nextjs/` or the plugin default.
- `src/app/globals.css` (`globals-css`, type `css`): Tailwind v4 theme variables (`--primary`, `--primary-foreground`, surfaces) with `/* Custom CustomStyles START */` protected region.
- `src/app/layout.tsx` (`root-layout`, type `tsx`): Next.js App Router root layout with navbar, configured `metadata`, and `// Custom Imports START` protected region.
- `src/app/page.tsx` (`home-page`, type `tsx`): Firewake-styled Server Component homepage hero and generated model overview with `// Custom Imports START` protected region.
- `src/models/<entity>.ts` (`entity-types`, type `ts`): TypeScript interface for each Firewake entity model with `Imports` and `Fields` protected regions.
- `src/models/index.ts` (`entity-index`, type `ts`): Barrel export for all generated entity interfaces with `Exports` protected region.

Code placed inside `// Custom <Id> START` … `// Custom <Id> END` (or `/* Custom <Id> START */` … `/* Custom <Id> END */` in CSS) is preserved across regenerations. Marker formats can be overridden per plugin or template type via `plugins.nextjs.customIdentifierStart` / `customIdentifierEnd` in `firewake/firewake.yaml`.

## Commands

Declared directly in `package.json#firewake.commands.new`:

- `default`: Runs `npx --yes create-next-app@15 {{projectName}} --ts --eslint --tailwind --app --src-dir --use-npm --yes`.
- `pnpm`: Runs `pnpm create next-app@15 {{projectName}} --ts --eslint --tailwind --app --src-dir --use-pnpm --yes`.

## Verification

From the repository root:

```sh
pnpm --filter @firewake/plugin-nextjs check
```

For local testing through a local npm registry (Verdaccio) or authoring new plugins, see [docs/plugins/authoring.md](../../docs/plugins/authoring.md).
