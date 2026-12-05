import { EventEmitter } from "node:events";
import { registerHooks } from "node:module";

const scenario = process.env.FIREWAKE_TEST_LAUNCHER;
let finishStudio;

registerHooks({
	resolve(specifier, context, nextResolve) {
		if (specifier === "open" || specifier === "@firewake/studio") {
			return { url: import.meta.url, shortCircuit: true };
		}
		return nextResolve(specifier, context);
	},
});

export async function startStudio({ port }) {
	if (scenario === "occupied-port") {
		throw Object.assign(new Error("Address in use"), { code: "EADDRINUSE" });
	}

	const closed = new Promise((resolve) => {
		finishStudio = resolve;
	});

	return {
		url: `http://127.0.0.1:${port}`,
		closed,
		close: finishStudio,
	};
}

export default async function open() {
	const child = Object.assign(new EventEmitter(), {
		exitCode: null,
		signalCode: null,
	});

	if (scenario === "already-exited") child.exitCode = 1;
	if (scenario === "already-signaled") child.signalCode = "SIGTERM";
	if (scenario === "success") child.exitCode = 0;

	setImmediate(() => {
		if (scenario === "async-failure") {
			child.emit("error", new Error("Launcher failed"));
		}
		if (scenario === "async-failure" || scenario === "async-exit") {
			child.emit("exit", 1, null);
		}
		finishStudio();
	});

	return child;
}
