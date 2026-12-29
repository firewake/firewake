import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["src/index.ts", "src/constants.ts"],
	format: "esm",
	dts: true,
	clean: true,
	exports: false,
});
