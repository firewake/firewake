import { once } from "node:events";
import { createServer } from "node:http";
import { isAbsolute } from "node:path";

const host = "127.0.0.1";
let running = false;

async function loadMiddleware() {
	try {
		const { middleware } = await import("../.output/server/index.mjs");
		return middleware;
	} catch (error) {
		if (
			error?.code === "ERR_MODULE_NOT_FOUND" &&
			error.url === new URL("../.output/server/index.mjs", import.meta.url).href
		) {
			throw new Error(
				"Studio was not built. Run `pnpm build` in the Firewake checkout or reinstall a complete Firewake package.",
				{ cause: error },
			);
		}
		throw error;
	}
}

export async function startStudio({ projectRoot, port }) {
	if (!isAbsolute(projectRoot)) {
		throw new Error("Studio requires an absolute project root.");
	}
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error("Studio requires a port between 1 and 65535.");
	}
	if (running)
		throw new Error("A Studio server is already running in this process.");
	running = true;
	const previousRoot = process.env.FIREWAKE_STUDIO_ROOT;
	const reset = () => {
		if (previousRoot === undefined) delete process.env.FIREWAKE_STUDIO_ROOT;
		else process.env.FIREWAKE_STUDIO_ROOT = previousRoot;
		running = false;
	};
	process.env.FIREWAKE_STUDIO_ROOT = projectRoot;

	try {
		const middleware = await loadMiddleware();
		const authority = `${host}:${port}`;
		const url = `http://${authority}`;
		const server = createServer((request, response) => {
			// A browser reaching loopback through a different hostname is not Studio.
			if (request.headers.host !== authority) {
				response.writeHead(403).end();
				return;
			}
			if (
				request.method !== "GET" &&
				request.method !== "HEAD" &&
				request.headers.origin !== url
			) {
				response.writeHead(403).end();
				return;
			}
			middleware(request, response);
		});
		const ready = once(server, "listening");
		server.listen(port, host);
		await ready;
		const closed = new Promise((resolve) => {
			server.once("close", () => {
				reset();
				resolve();
			});
		});
		return { url, closed, close: () => server.close() };
	} catch (error) {
		reset();
		throw error;
	}
}
