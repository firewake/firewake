# Authoring & Testing Firewake Plugins

Firewake plugins are standard npm packages declared in a workspace's `firewake/package.json`. In Increment 1, plugins are purely declarative — Firewake never imports or executes JavaScript from a plugin package, and all plugin metadata and scaffold commands live directly inside `package.json#firewake`.

## Quickstart: build & validate a plugin

### 1. Scaffold the plugin package

Run `firewake plugin create` outside an existing Firewake workspace:

```sh
firewake plugin create ./firewake-plugin-astro \
  --name firewake-plugin-astro \
  --id astro \
  --display-name "Astro" \
  --description "Astro project-type plugin for Firewake"
```

This generates a minimal, self-contained package:

```text
firewake-plugin-astro/
├── package.json        # Declares the "firewake" metadata and scaffold commands
└── README.md
```

_(For an `integration` plugin instead of a `project-type`, pass `--kind integration` — no `commands` block is required.)_

### 2. Define your scaffold commands in `package.json#firewake`

Project-type plugins declare their scaffold commands as structured `argv` arrays under `firewake.commands.new`:

```json
{
	"name": "firewake-plugin-astro",
	"version": "0.1.0",
	"files": ["README.md"],
	"scripts": {
		"check": "firewake plugin check"
	},
	"firewake": {
		"pluginVersion": 1,
		"id": "astro",
		"kind": "project-type",
		"displayName": "Astro",
		"description": "Astro project-type plugin for Firewake",
		"commands": {
			"new": {
				"default": [
					[
						"npx",
						"--yes",
						"create-astro@latest",
						"{{projectName}}",
						"--template",
						"minimal",
						"--no-install",
						"--no-git",
						"--yes"
					]
				],
				"pnpm": [
					[
						"pnpm",
						"create",
						"astro@latest",
						"{{projectName}}",
						"--template",
						"minimal",
						"--no-install",
						"--no-git",
						"--yes"
					]
				]
			}
		}
	}
}
```

### 3. Validate your plugin

Run `firewake plugin check` inside the plugin directory (or pass its path):

```sh
cd firewake-plugin-astro
firewake plugin check
```

`firewake plugin check` validates `package.json#firewake` against the Zod contract and dry-renders every `commands.new` variant against sample values — without running any external commands.

## Testing locally with Verdaccio

Firewake installs plugins strictly by npm package name or shorthand (for example `nextjs` or `@firewake/plugin-nextjs@0.1.0`), just like `create-next-app` or `astro add`. To test your plugin end-to-end before publishing to npmjs.org, run a local [Verdaccio](https://verdaccio.org/) registry:

### 1. Start Verdaccio in a separate terminal

```sh
pnpm dlx verdaccio
```

_(Verdaccio 7 requires Node.js 24+. If your local shell runs Node.js 22, run `pnpm dlx verdaccio@6` instead. Avoid running `npx verdaccio` inside the Firewake repository root because `devEngines` enforces `pnpm` there.)_

Verdaccio listens at `http://localhost:4873/`.

### 2. Create a local user and publish your plugin

Outside the Firewake repo, register a throwaway local user once:

```sh
npm adduser --registry http://localhost:4873
```

Ensure `"private": true` is not set in your plugin's `package.json`, then publish to Verdaccio:

```sh
cd ./firewake-plugin-astro
npm publish --registry http://localhost:4873
# Or inside a pnpm workspace:
pnpm publish --registry http://localhost:4873 --no-git-checks
```

### 3. Point your scope (or `FIREWAKE_NPM_REGISTRY`) to Verdaccio

Option A — scope mapping in `~/.npmrc` (`C:\Users\<you>\.npmrc` on Windows):

```ini
@my-org:registry=http://localhost:4873/
```

_(For testing official `@firewake/*` plugins, use `@firewake:registry=http://localhost:4873/`.)_

Option B — one-off environment variable for a single test shell:

```sh
FIREWAKE_NPM_REGISTRY=http://localhost:4873 firewake new my-app --type firewake-plugin-astro --yes
```

### 4. Test real registry workflows

```sh
# Fast check without running the scaffold command
firewake new my-app --type @my-org/firewake-plugin-astro --no-scaffold

# Full scaffold check
firewake new my-app-full --type @my-org/firewake-plugin-astro --yes

# Integration workflow
cd my-app-full
firewake plugin add @my-org/firewake-plugin-tailwind
firewake plugin list
firewake studio
firewake plugin update
firewake plugin remove tailwind

# Restore declared plugins from lockfile
rm -rf firewake/node_modules
firewake install
```

When finished, remove the temporary `@...:registry=http://localhost:4873/` line from `~/.npmrc`.

## Publishing to npm

Before running `npm publish` (or `pnpm publish`):

1. Remove `"private": true` from `package.json` if present.
2. For scoped packages (`@scope/name`), add:

   ```json
   "publishConfig": {
     "access": "public"
   }
   ```

3. Run `firewake plugin check`.
4. Publish with `npm publish` (or `pnpm publish --access public`).

---

## Reference

### Plugin kinds

- `project-type`: Defines the type of a workspace (`type` in `firewake/firewake.yaml`). Selected once during `firewake new <name> <type>` and immutable afterwards (can only be updated to newer versions of the same package). Must declare `firewake.commands.new.default`.
- `integration`: Additional plugins that can be added, updated, or removed at any time via CLI (`firewake plugin add/remove/update`) or Firewake Studio.

### Contract (`package.json#firewake`)

| Field           | Required               | Description                                                                                                                                          |
| --------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pluginVersion` | Yes                    | Contract format version. Currently `1`. Newer versions fail with `PLUGIN_INCOMPATIBLE`.                                                              |
| `id`            | Yes                    | Lowercase kebab-case identifier starting with a letter (`^[a-z][a-z0-9-]*$`).                                                                        |
| `kind`          | Yes                    | Either `"project-type"` or `"integration"`.                                                                                                          |
| `displayName`   | Yes                    | Human-readable display name shown in CLI and Studio.                                                                                                 |
| `description`   | No                     | Short summary of the plugin.                                                                                                                         |
| `commands.new`  | Yes for `project-type` | Object with `default` (required) and optional `npm`, `pnpm`, `yarn`, `bun` overrides. Each entry is an array of `argv` string arrays (`string[][]`). |
| `config`        | No                     | Optional declarative workspace configuration fields stored under `plugins.<id>` in `firewake/firewake.yaml` and rendered in Studio.                  |
| `templates`     | No                     | Optional array of declarative Handlebars file templates rendered by `firewake generate` and Studio.                                                  |

Unknown keys inside `firewake` are ignored at runtime so future contract versions can add optional fields without breaking older Firewake releases.

### Workspace configuration fields (`firewake.config`)

Both `project-type` and `integration` plugins can declare workspace-level configuration fields in `package.json#firewake.config.fields`. Values are stored under `plugins.<plugin-id>` in `firewake/firewake.yaml`. Loading `firewake.yaml` is lenient (unknown plugin keys are kept so clones and removed plugins never unload a workspace). Writes via Studio/API validate field keys and values against the installed plugin manifest. Resolved values (with defaults) are exposed to templates as `workspace.plugins.<plugin-id>.<key>`, and rendered as editable form fields in Firewake Studio when `studio.placement` is configured:

```json
{
	"firewake": {
		"pluginVersion": 1,
		"id": "nextjs",
		"kind": "project-type",
		"displayName": "Next.js",
		"config": {
			"fields": [
				{
					"key": "title",
					"type": "string",
					"label": "Page title",
					"description": "Default document title shown in browser tabs.",
					"placeholder": "My Next.js App",
					"required": false,
					"studio": { "placement": "project" }
				},
				{
					"key": "description",
					"type": "text",
					"label": "Meta description",
					"required": false,
					"studio": { "placement": "project" }
				},
				{
					"key": "logo",
					"type": "image",
					"label": "Brand logo",
					"accept": [".svg", ".png", ".webp"],
					"output": "public/brand/logo{{extension}}",
					"defaultAsset": "assets/default-logo.svg",
					"studio": { "placement": "project" }
				},
				{
					"key": "primaryColor",
					"type": "color",
					"label": "Primary color",
					"default": "#e25822",
					"studio": { "placement": "project" }
				}
			]
		}
	}
}
```

| Field              | Required | Description                                                                                                                                    |
| ------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`              | Yes      | Unique field key within the plugin (`^[a-z][a-zA-Z0-9_-]*$`).                                                                                  |
| `type`             | Yes      | `"string"` (single-line), `"text"` (multi-line), `"color"` (hex `#RRGGBB`/`#RRGGBBAA` picker), or `"image"` (asset).                           |
| `label`            | Yes      | Human-readable label displayed in Studio forms and validation messages.                                                                        |
| `description`      | No       | Optional helper text shown beneath the label in Studio.                                                                                        |
| `placeholder`      | No       | Optional placeholder shown inside the Studio input.                                                                                            |
| `required`         | No       | When `true`, a non-empty value must resolve (default `false`). A declared `default` satisfies this when the key is unset or cleared.           |
| `default`          | No       | Optional non-empty fallback for `string`, `text`, or `color` fields when unset or whitespace-only.                                             |
| `accept`           | No       | (`image` only) Allowed lowercase extensions (e.g. `[".svg", ".png", ".webp"]`).                                                                |
| `output`           | Yes*     | (`image` only, required) Workspace-relative target path outside `firewake/` (supports `{{extension}}`), e.g. `public/brand/logo{{extension}}`. |
| `defaultAsset`     | No       | (`image` only) Relative path inside the plugin package copied to `output` when no custom image is configured.                                  |
| `studio.placement` | No       | Where Studio renders the field. Currently supports `"project"` (the **Project** route).                                                        |

For `"image"` fields, Firewake keeps custom uploaded source files under `firewake/assets/<plugin-id>/<field-key><ext>` and stores that workspace-relative path in `firewake/firewake.yaml`. Each `firewake generate` run copies and overwrites the target `output` path from the configured asset (or the plugin's `defaultAsset` when unset). Sibling files matching the same `output` stem with a different accepted extension are removed after a successful generate (and for App Router `src/app/icon.*` outputs, leftover scaffold `src/app/favicon.ico` is removed too). Both `firewake/assets/` and generated app outputs are committed normally so cloned repositories build without missing artifacts. When `output` begins with `public/`, templates receive the derived public URL (e.g. `/brand/logo.svg`) at `workspace.plugins.<plugin-id>.<key>`; non-`public/` outputs (such as `src/app/icon.svg`) resolve to `null` in template context because they are not served as static URLs.

For `"color"` fields, Studio and config writes enforce hex (`#RRGGBB` / `#RRGGBBAA`). Hand-edited invalid values in YAML fall back to the field `default` (or `null`) during generate and emit an `INVALID_PLUGIN_CONFIG` warning so CSS templates never receive unvalidated tokens.

### File templates (`firewake.templates`)

Both `project-type` and `integration` plugins can declare Handlebars templates in `package.json#firewake.templates` and ship the referenced `.hbs` files in `package.json#files`:

```json
{
	"files": ["templates", "README.md"],
	"firewake": {
		"pluginVersion": 1,
		"id": "nextjs",
		"kind": "project-type",
		"displayName": "Next.js",
		"templates": [
			{
				"id": "root-layout",
				"scope": "workspace",
				"source": "templates/layout.tsx.hbs",
				"output": "src/app/layout.tsx",
				"description": "Next.js App Router root layout with configured metadata"
			},
			{
				"id": "entity-types",
				"scope": "entity",
				"source": "templates/entity.ts.hbs",
				"output": "src/models/{{entity.name}}.ts",
				"description": "TypeScript interface for each entity model"
			},
			{
				"id": "entity-index",
				"scope": "workspace",
				"source": "templates/index.ts.hbs",
				"output": "src/models/index.ts"
			}
		]
	}
}
```

| Field         | Required | Description                                                                                                        |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| `id`          | Yes      | Unique lowercase kebab-case identifier within the plugin (`^[a-z][a-z0-9-]*$`).                                    |
| `scope`       | Yes      | `"workspace"` (rendered once per workspace) or `"entity"` (rendered once per model under `firewake/models/`).      |
| `type`        | No       | Optional template file type (e.g. `"ts"`, `"tsx"`, `"html"`, `"css"`) used to select type-specific custom markers. |
| `source`      | Yes      | Relative path to the `.hbs` file inside the plugin package. Verified to stay inside the package directory.         |
| `output`      | Yes      | Handlebars path template relative to the workspace root. Cannot escape the workspace or write inside `firewake/`.  |
| `description` | No       | Optional human-readable description of the generated artifact.                                                     |

#### Template context contract

Templates are rendered with Handlebars (`strict: true`, `noEscape: true`). All documented fields are always present on each context object (optional values are `null`), so `{{#if description}}` works cleanly while typos fail strictly with `TEMPLATE_RENDER_ERROR`.

- **`workspace` scope** receives `{ workspace, entities }`:
  - `workspace`: `{ name, schemaVersion, type, plugins }`
    - `plugins`: map keyed by installed plugin `id`; each declared config field key is always present (configured YAML value, field `default`, or `null`)
  - `entities`: sorted array of `{ name, description, attributes, relations, relationTargets }`
    - `attributes`: sorted array of `{ name, type, required, unique, description, values, default }`
    - `relations`: sorted array of `{ name, type, target, required, inverse, onDelete, through, description }`
    - `relationTargets`: sorted, deduplicated array of external target entity names (excluding self-relations)
- **`entity` scope** receives `{ workspace, entities, entity }`, where `entity` is the current element of `entities`.

Built-in Handlebars helpers: `pascalCase`, `camelCase`, `kebabCase`, `snakeCase` (from `change-case`), `eq`, `json`, and `customRegion` in block form `{{#customRegion "RegionId"}}...{{/customRegion}}` or inline form `{{customRegion "RegionId"}}`.

#### Protected regions & regeneration (`customIdentifierStart` / `customIdentifierEnd`)

Templates can anchor named manual code sections that survive regeneration when models or templates change. `customRegion` writes the effective start and end markers for a stable region ID. Markers must appear on their own output line, with optional leading or trailing spaces or tabs. Region IDs must match `^[A-Za-z0-9][A-Za-z0-9._:-]*$`.

**Block form** uses an opening tag, an optional default body, and a closing tag:

```hbs
{{#customRegion "RegionId"}}
optional default body
{{/customRegion}}
```

- Opening tag: `{{#customRegion "RegionId"}}`
- Closing tag: `{{/customRegion}}`
- The body is the template default for a new or still-empty generated file. On later regenerations, Firewake keeps the manual body already stored between the matching markers.

Example with a default body:

```hbs
"use client";
import { useState } from "react";

export function ModelsPanel() {
	{{#customRegion "StateManagement"}}
	const [query, setQuery] = useState("");
	{{/customRegion}}
}
```

Rendered with the TypeScript marker format:

```ts
export function ModelsPanel() {
	// Custom StateManagement START
	const [query, setQuery] = useState("");
	// Custom StateManagement END
}
```

Empty block regions are valid and keep their markers:

```hbs
{{#customRegion "Imports"}}
{{/customRegion}}
```

Indent the helper line to match the surrounding code. Empty regions keep that same marker indent:

```hbs
export interface User {
	{{#customRegion "Fields"}}
	{{/customRegion}}
}
```

**Inline form** writes an empty region and has no closing tag:

```hbs
{{customRegion "RegionId"}}
```

- Inline tag: `{{customRegion "RegionId"}}`
- There is no `{{/customRegion}}` for this form
- The helper writes the start marker, a newline, and the end marker
- Use inline only for empty regions

Rendered with the TypeScript marker format:

```ts
// Custom RegionId START
// Custom RegionId END
```

Place both the block tags and the inline tag on their own template lines so each generated marker occupies a whole output line. The helper uses the indent of that template line for the generated markers:

```hbs
export function NotesPanel() {
	{{customRegion "Notes"}}
}
```

Because regeneration matches whole marker lines, keep the generated start and end markers on separate lines and out of surrounding code.

Plugins can declare default marker patterns in `package.json#firewake`, and workspaces can override them under `plugins.<plugin-id>` in `firewake/firewake.yaml`. Each field accepts either a single-line string containing `{{Identifier}}` exactly once, or a map keyed by template `type` (plus optional `"default"`):

```json
{
	"firewake": {
		"customIdentifierStart": {
			"ts": "// Custom {{Identifier}} START",
			"tsx": "// Custom {{Identifier}} START",
			"css": "/* Custom {{Identifier}} START */"
		},
		"customIdentifierEnd": {
			"ts": "// Custom {{Identifier}} END",
			"tsx": "// Custom {{Identifier}} END",
			"css": "/* Custom {{Identifier}} END */"
		}
	}
}
```

Workspace YAML override example (`firewake/firewake.yaml` — always quote values starting with `#` so YAML does not treat them as comments):

```yaml
plugins:
  nextjs:
    customIdentifierStart:
      default: "# Custom {{Identifier}} START"
      ts: "// Custom {{Identifier}} START"
      html: "<!-- Custom {{Identifier}} START -->"
    customIdentifierEnd:
      default: "# Custom {{Identifier}} END"
      ts: "// Custom {{Identifier}} END"
      html: "<!-- Custom {{Identifier}} END -->"
```

Resolution precedence per marker (`start` and `end` independently):

1. Workspace YAML `type` entry (only when the template declares `type`)
2. Workspace YAML default (scalar string or `"default"` map entry)
3. Plugin manifest `type` entry (only when the template declares `type`)
4. Plugin manifest default (scalar string or `"default"` map entry)
5. Built-in default (`# Custom {{Identifier}} START` / `# Custom {{Identifier}} END`)

Regeneration rules and boundaries:

- **Whole-line literal matching**: Markers must stand on their own line (optional leading/trailing spaces or tabs). Block opening/closing tags and the inline `{{customRegion "RegionId"}}` tag should therefore sit on their own template lines. Region identifiers must match `^[A-Za-z0-9][A-Za-z0-9._:-]*$`. Ambiguous start/end pairs are rejected.
- **Stable ID matching per file**: Regions are matched by ID within each output file, not by order or line position. Surrounding code, marker lines, and region order come from the newly rendered template; manual bodies inside matching markers are spliced verbatim (including empty bodies and CRLF endings). New region IDs receive their template default.
- **First adoption & format switches**: Existing files with no markers matching the currently configured format are overwritten cleanly so markers are inserted. Only the currently configured format is active — Firewake does not keep marker history or auto-migrate when you change marker syntax.
- **Edits outside markers**: Code outside protected markers is always regenerated from the template.
- **Safety errors before writing**: Duplicate region IDs, nested markers, unclosed/unmatched markers, region IDs removed from a template, symlink targets, invalid UTF-8 targets, invalid marker configuration, and concurrent edits detected before writing starts fail without changing files. If a later file in the same batch fails after writing has begun, already written files stay updated; re-run generation to continue from the new plan.
- **Studio preview parity**: Firewake Studio (`/generate`) uses the same Core planner as `firewake generate`, displaying each template's declared `type`, effective marker patterns, concrete region markers, and live merged preview.

`firewake plugin check` validates every template entry in `package.json#firewake.templates`, verifies that `source` exists inside the plugin package, and checks Handlebars syntax for both `output` and template contents. Run `firewake generate` (or **Generate** on the Studio dashboard) inside a workspace to render all installed plugin templates.

### Placeholders & security

Each argument string inside `firewake.commands.new` supports strict placeholder substitution:

| Placeholder                                  | Description                                                 |
| -------------------------------------------- | ----------------------------------------------------------- |
| `{{projectName}}` / `{{project-name}}`       | New workspace directory name (validated npm package name).  |
| `{{projectDir}}` / `{{project-dir}}`         | Absolute path of the target project directory.              |
| `{{packageManager}}` / `{{package-manager}}` | Selected package manager (`npm`, `pnpm`, `yarn`, or `bun`). |

- Unknown placeholders fail strictly with `TEMPLATE_RENDER_ERROR`.
- Commands are executed directly as `argv` arrays without a shell (`tinyexec`), so substituted values (including Windows backslashes or spaces) cannot split arguments or inject shell commands.
- Plugin manifests are validated from the registry **before** `npm install` touches workspace files, and lifecycle scripts are always disabled (`--ignore-scripts`).
- Official `@firewake/*` packages are trusted automatically; all other packages display the exact rendered commands and require interactive confirmation (or `--yes` in CI).
