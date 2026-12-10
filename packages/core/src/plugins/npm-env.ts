export interface CleanNpmEnvOptions {
	disableEngineStrict?: boolean;
}

export function createCleanNpmEnv(
	options: CleanNpmEnvOptions = {},
): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const [key, value] of Object.entries(process.env)) {
		if (value === undefined) continue;
		const lower = key.toLowerCase();
		if (
			lower.startsWith("npm_config_") ||
			lower.startsWith("npm_package_") ||
			lower === "npm_lifecycle_event" ||
			lower === "npm_lifecycle_script" ||
			lower === "npm_execpath" ||
			lower === "npm_node_execpath" ||
			lower === "init_cwd"
		) {
			continue;
		}
		env[key] = value;
	}

	if (options.disableEngineStrict ?? true) {
		env.npm_config_engine_strict = "false";
	}

	return env;
}
