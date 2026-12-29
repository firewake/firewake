# Firewake Studio

Studio is Firewake's local browser interface. The dashboard shows the project
name, project type, schema version, plugin count, and validation status. To
rename a project, open **Project**, select **Edit name**, and save. This updates
`firewake/firewake.yaml` without renaming the project directory. The schema
version and project type are fixed after workspace creation.

Open **Models** (`/models`) to view entity models from `firewake/models/*.yaml`,
create or delete entities, edit descriptions, and add, update, or remove core
attributes using comment-preserving YAML updates.

Open **Plugins** (`/plugins`) to inspect configured plugins, install missing
plugins from `firewake/package.json`, add or remove integration plugins, and
update any configured plugin (including the active project type). These actions
use the exact same Core operations as the CLI.

When Git is installed and the project directory is a repository root, the
dashboard also shows the checked-out branch or commit and the configured
remote. Supported remote addresses link to the repository. Use **Refresh Git
information** to update the display; Studio does not contact the Git remote.
Studio only contacts the npm registry when you explicitly run a plugin install,
add, or update action on the **Plugins** page (with lifecycle scripts disabled).

## Run Studio

Studio ships with the `firewake` CLI. You do not install `@firewake/studio`
separately for normal use.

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
startup; the workspace itself does not need an application `package.json`.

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

- **Core** owns workspace validation, YAML updates, and plugin operations. CLI
  and Studio use the same Core operations. Saves check the revision loaded by
  the UI, and plugin operations coordinate via a lockfile (`TOOLING_BUSY`).
- **CLI** owns commands, flags, terminal messages, and server lifecycle. It
  passes the project root to Studio; it does not implement a separate save path.
- **Studio** owns the UI, routes, and typed TanStack Start server functions.
  The server validates incoming requests, enforces same-origin writes, and calls
  Core; the browser imports types from `@firewake/core` and UI constants from
  `@firewake/core/browser`, and does not access the filesystem directly.

## Roadmap (incremental, not implemented yet)

1. **Plugin fields and schemas** _(partially implemented)_: declarative workspace
   config fields (`package.json#firewake.config.fields`) stored under
   `plugins.<id>` in `firewake/firewake.yaml` (lenient load, strict write) are
   implemented; Zod-from-JS plugins, isolated host process, `firewake sync`,
   committed JSON Schema artifact for editor linting, and Ajv validation in
   `firewake validate` remain planned.
2. **Schema-driven Studio forms** _(partially implemented)_: Studio renders
   declarative plugin `string`/`text` fields placed on `/project` with
   comment-preserving YAML patch saves; a full merged JSON Schema form
   renderer and additional placement targets remain planned.
3. **Integration plugin capabilities** and activation in `firewake.yaml`.
4. **File templates:** Handlebars templates from plugins with project-level
   overrides under `firewake/templates/<plugin-id>/`.
5. **Models and code generation** _(partially implemented)_: entity models
   under `firewake/models/`, relations, diagram visualization, and
   `firewake generate` / Studio `/generate` are implemented; plugin runtime
   actions and hooks remain planned.
6. **Plugin UI extensions:** Isolated custom editors served locally by Studio
   (for example via a sandboxed iframe).
