import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		// @oclif/test captures stdout/stderr; Vitest must not intercept console.
		disableConsoleIntercept: true,
		// Every file loads the CLI (and some spawn it), which is CPU and I/O heavy.
		// Running files in parallel made Windows CI runs up to ~10x slower.
		fileParallelism: false,
		hookTimeout: 30_000,
		include: ["test/**/*.test.ts"],
		// Tests switch process.cwd(), which is not supported in worker threads.
		pool: "forks",
		setupFiles: ["./test/setup.ts"],
		testTimeout: 30_000,
	},
});
