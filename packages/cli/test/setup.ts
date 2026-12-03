import { settings } from "@oclif/core";

// Vitest runs with NODE_ENV=test, which makes oclif try to auto-transpile the
// TypeScript sources via tsx/ts-node. Tests must load the compiled `dist/`
// commands exactly like the published CLI does.
settings.enableAutoTranspile = false;
