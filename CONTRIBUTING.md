# Contributing to firewake

## Requirements

- Node.js `>=24.11.0 <25`
- pnpm 12.21.0

The repository pins pnpm via `packageManager` / `devEngines.packageManager` and enforces the Node engine with `engines` plus `engine-strict=true`.

## Local setup

```sh
pnpm install
pnpm lint:ci
pnpm typecheck
pnpm build
pnpm test
```

`pnpm test` runs both Core unit tests and CLI integration tests. CLI command tests run in-process against the built `dist/` output; a few smoke tests additionally spawn the real `bin/run.js` to verify the executable wiring.

## Pull requests

- Keep a change focused and include tests for observable behavior.
- Preserve the workspace contract: configuration is at `firewake/firewake.yaml`, and no implicit parent-directory discovery exists.
- Run the full local quality gate before requesting review.

GitHub Actions repeats the quality gate on Linux and exercises the built CLI on Windows.
