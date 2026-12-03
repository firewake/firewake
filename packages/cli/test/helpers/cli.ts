// Single entry point for the CLI integration test helpers.
//
// - `runFirewake`: runs a command in-process against the built `dist/` (default).
// - `runBin`: spawns the real `bin/run.js` (reserved for smoke tests).
export { runBin } from "./bin.js";
export { runFirewake } from "./run-command.js";
