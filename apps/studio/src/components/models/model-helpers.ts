import type { LoadedModel } from "@firewake/core";

export const selectClassName =
	"flex h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";

export function getIncomingReferences(
	allModels: readonly LoadedModel[],
	targetName: string,
): string[] {
	const refs: string[] = [];
	for (const candidate of allModels) {
		if (candidate.name === targetName) continue;
		for (const [relName, rel] of Object.entries(
			candidate.config.relations ?? {},
		)) {
			if (rel.target === targetName) {
				refs.push(`${candidate.name}.${relName}`);
			}
		}
	}
	return refs;
}
