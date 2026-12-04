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
```

For changes to Studio or its packaging, also run the
[packaged Studio smoke test](./apps/studio/README.md#develop-studio).

## Pull requests

- Keep a change focused.
- Preserve the workspace contract: configuration is at `firewake/firewake.yaml`, and no implicit parent-directory discovery exists.
- Run the full local quality gate before requesting review.

GitHub Actions repeats the quality gate and a `node packages/cli/bin/run.js --help` start check.
