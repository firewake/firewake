import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const config = defineConfig({
	plugins: [
		nitro({
			preset: "node-middleware",
			serveStatic: true,
			rollupConfig: { external: [/^@sentry\//] },
		}),

		tanstackStart(),
		viteReact(),
	],
});

export default config;
