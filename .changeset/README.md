# Changesets

Firewake uses [Changesets](https://github.com/changesets/changesets) to version and publish packages.

When a pull request changes a publishable package (`@firewake/cli`, `@firewake/sdk`, `@firewake/core`, `@firewake/studio`, or `@firewake/plugin-nextjs`), add a changeset:

```sh
pnpm changeset
```

After merge to `main`, CI opens or updates a **Version Packages** pull request. Merging that PR bumps versions, updates changelogs, and publishes to npm.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the full release workflow.
