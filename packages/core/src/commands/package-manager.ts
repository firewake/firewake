import { type PackageManager, SUPPORTED_PACKAGE_MANAGERS } from "@firewake/sdk";
import { detect, getUserAgent } from "package-manager-detector/detect";

export function isSupportedPackageManager(
	value: string,
): value is PackageManager {
	return (SUPPORTED_PACKAGE_MANAGERS as readonly string[]).includes(value);
}

function toSupportedPackageManager(
	agent: string | null | undefined,
): PackageManager | undefined {
	if (!agent) return undefined;
	const name = agent.split("@")[0]?.toLowerCase();
	if (name && isSupportedPackageManager(name)) {
		return name;
	}
	return undefined;
}

export async function detectPackageManager(
	override?: PackageManager,
	cwd?: string,
): Promise<PackageManager> {
	if (override !== undefined) {
		return override;
	}

	const fromAgent = toSupportedPackageManager(getUserAgent());
	if (fromAgent !== undefined) {
		return fromAgent;
	}

	if (cwd !== undefined) {
		const detected = await detect({ cwd });
		const fromDir = toSupportedPackageManager(detected?.name);
		if (fromDir !== undefined) {
			return fromDir;
		}
	}

	return "npm";
}
