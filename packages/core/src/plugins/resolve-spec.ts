import npa from "npm-package-arg";

export const BUILTIN_PLUGIN_SHORTHANDS: Readonly<Record<string, string>> =
	Object.freeze(
		Object.assign(Object.create(null) as Record<string, string>, {
			nextjs: "@firewake/plugin-nextjs",
			next: "@firewake/plugin-nextjs",
		}),
	);

export interface ResolvedPluginSpec {
	input: string;
	spec: string;
	packageName: string;
	shorthand?: string;
}

export type ResolvePluginSpecResult =
	| { success: true; resolved: ResolvedPluginSpec }
	| {
			success: false;
			issue: { code: "PLUGIN_INVALID"; message: string };
	  };

export function resolvePluginSpec(rawInput: string): ResolvePluginSpecResult {
	const input = rawInput.trim();
	if (input.length === 0) {
		return {
			success: false,
			issue: {
				code: "PLUGIN_INVALID",
				message: "Plugin specification must not be empty.",
			},
		};
	}

	const normalizedKey = input.toLowerCase();
	const shorthandTarget = Object.hasOwn(
		BUILTIN_PLUGIN_SHORTHANDS,
		normalizedKey,
	)
		? BUILTIN_PLUGIN_SHORTHANDS[normalizedKey]
		: undefined;
	if (shorthandTarget !== undefined) {
		return {
			success: true,
			resolved: {
				input,
				spec: shorthandTarget,
				packageName: shorthandTarget,
				shorthand: normalizedKey,
			},
		};
	}

	let parsed: ReturnType<typeof npa>;
	try {
		parsed = npa(input);
	} catch (error) {
		return {
			success: false,
			issue: {
				code: "PLUGIN_INVALID",
				message:
					error instanceof Error
						? `Invalid plugin specification "${input}": ${error.message}`
						: `Invalid plugin specification "${input}".`,
			},
		};
	}

	if (
		(parsed.type === "tag" ||
			parsed.type === "version" ||
			parsed.type === "range") &&
		parsed.name
	) {
		return {
			success: true,
			resolved: {
				input,
				spec: parsed.raw,
				packageName: parsed.name,
			},
		};
	}

	return {
		success: false,
		issue: {
			code: "PLUGIN_INVALID",
			message: `Unsupported plugin specification "${input}". Use an npm package name or shorthand (e.g. "nextjs" or "@firewake/plugin-nextjs").`,
		},
	};
}
