import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		hookTimeout: 10_000,
		include: ["test/**/*.test.ts"],
		testTimeout: 10_000,
	},
});
