# Contributing to firewake

## Requirements

- Node.js `>=24.11.0 <25`
- pnpm 12.21.0

The repository pins pnpm via `packageManager` / `devEngines.packageManager` and enforces the Node engine with `engines` plus `engine-strict=true`.

## Local setup

```sh
pnpm install
pnpm lint:ci
pnpm build
pnpm typecheck
pnpm test
pnpm check
```

## Running the local CLI & developing plugins

After `pnpm build`, you can run the built CLI directly or link it globally on your `PATH`:

```sh
# Direct invocation
node packages/cli/bin/run.js --help

# Optional: expose `firewake` globally (re-run `pnpm build` after source changes)
pnpm --filter firewake link --global
```

Official plugins live under `plugins/` (for example `plugins/nextjs`) and are verified by `pnpm check`. To test a plugin locally against a real workspace (via a local Verdaccio registry), see [docs/plugins/authoring.md](./docs/plugins/authoring.md).

## Pull requests

- Keep a change focused.
- Preserve the workspace contract: configuration is at `firewake/firewake.yaml`, and no implicit parent-directory discovery exists.
- Run the full local quality gate before requesting review.

GitHub Actions repeats the quality gate and a `node packages/cli/bin/run.js --help` start check.
