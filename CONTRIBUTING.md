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
pnpm --filter @firewake/cli link --global
```

Official plugins live under `plugins/` (for example `plugins/nextjs`) and are verified by `pnpm check`. To test a plugin locally against a real workspace (via a local Verdaccio registry), see [docs/plugins/authoring.md](./docs/plugins/authoring.md).

## Pull requests

- Keep a change focused.
- Preserve the workspace contract: configuration is at `firewake/firewake.yaml`, and no implicit parent-directory discovery exists.
- Run the full local quality gate before requesting review.
- If your change affects a publishable package (`@firewake/cli`, `@firewake/sdk`, `@firewake/core`, `@firewake/studio`, or `@firewake/plugin-nextjs`), add a changeset:

```sh
pnpm changeset
```

Choose `patch`, `minor`, or `major` for each affected package and write a short summary for the changelog.

GitHub Actions repeats the quality gate and a `node packages/cli/bin/run.js --help` start check.

## Releases

Firewake uses [Changesets](https://github.com/changesets/changesets). Publishing happens only from CI on `main`.

1. Merge feature PRs that include changeset files under `.changeset/`.
2. The **Release** workflow opens or updates a **Version Packages** pull request (version bumps + changelogs).
3. Review and merge that PR when you want to publish.
4. The same workflow then runs `changeset publish` and uploads packages to npm.

Do not publish packages from a laptop for normal releases. Publishing uses
[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC) from
the Release workflow — no long-lived `NPM_TOKEN` secret.

Each publishable package on npmjs.com must list a trusted publisher for this
repository and workflow file (`.github/workflows/release.yml`). The first ever
publish of a new package name still needs a one-time bootstrap (stub publish +
trusted-publisher config); afterwards CI owns all releases.
