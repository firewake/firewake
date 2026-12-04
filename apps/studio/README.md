# Firewake Studio

Studio is Firewake's local browser interface. The read-only dashboard shows
the project name, schema version, and validation status. To rename a project,
open **Project**, select **Edit name**, and save. This updates
`firewake/firewake.yaml` without renaming the project directory. The schema
version is read-only.

When Git is installed and the project directory is a repository root, the
dashboard also shows the checked-out branch or commit and the configured
remote. Supported remote addresses link to the repository. Use **Refresh Git
information** to update the display; Studio does not contact the remote.

## Run Studio

With the Firewake CLI available:

```sh
firewake new mybakery
```
```sh
cd mybakery
```
```sh
firewake studio
```

`firewake ui` is an alias with the same flags. Studio opens
`http://127.0.0.1:54321` by default and stays in the foreground until Ctrl+C.
Use `--port 54322` to choose another port or `--no-open` to print the URL
without opening a browser. Studio uses exactly the current directory; it
does not search parent directories.

For a local checkout, run `pnpm install` and `pnpm build` from the repository
root. Then run `node <checkout>/packages/cli/bin/run.js studio` from the
workspace you want to open. The built CLI starts the packaged Node server and
serves prebuilt browser assets. There is no dev server, download, or build at
startup; the workspace itself does not need a `package.json`.

## Develop Studio

Build Core once (`pnpm --filter @firewake/core build`) and start the
development server from the repository root with an explicit workspace path:

```sh
FIREWAKE_STUDIO_ROOT=/absolute/path/to/mybakery pnpm --filter @firewake/studio dev
```

PowerShell:

```powershell
$env:FIREWAKE_STUDIO_ROOT = 'C:\path\to\mybakery'
```
```powershell
pnpm --filter @firewake/studio dev
```

The development server uses loopback port `3000`. TanStack Router generates
the route tree from `src/routes/`. The production build uses the Nitro Node
middleware preset; the Studio launcher owns the local HTTP listener.

The UI uses shadcn/ui components and Tailwind CSS v4. Styles and icons are
bundled with Studio and do not require a CDN.

## Responsibilities

- **Core** owns workspace validation and file changes. CLI and Studio use
  the same Core operations. A save checks the revision loaded by the UI and
  asks the user to reload if the YAML has changed.
- **CLI** owns the command, flags, terminal messages, and server lifecycle. It
  passes the project root to Studio; it does not implement a separate save path.
- **Studio** owns the UI, routes, and typed TanStack Start server functions.
  The server validates incoming requests and calls Core; the browser does
  not import Core runtime code or access the filesystem directly.

## Roadmap (not implemented)

1. Read and edit models, visualize relations in an ORM diagram, and make the
   same validation and generation operations available from CLI and Studio.
   Workspace files remain the source of truth.
2. Install project-type and integration plugins in `.firewake/tooling/`,
   independent of the target application's language or dependencies. Commit
   the tooling manifest and lockfile, not `node_modules`. Activate installed
   plugins in `firewake/firewake.yaml`. A shared Core registry will resolve
   their Node entries, schemas, actions, hooks, and templates.
3. Render plugin fields from JSON Schema and UI metadata using JSON Forms.
   For example, a Supabase integration can contribute a field that Core
   validates and a migration action that both CLI and Studio call, without
   shipping any React code.
4. For a custom editor (such as a Supabase policy editor), the same package
   can ship a separate browser bundle. Studio will serve its manifest, chunks,
   and CSS locally and load the editor into a fixed UI slot using Module
   Federation. This will not add Start routes or server functions at runtime;
   plugin actions go through a fixed host entry and Core validates their input.
   Before committing to the SDK, verify that a plugin installed after the
   Studio build works offline without a rebuild, including on Windows.
