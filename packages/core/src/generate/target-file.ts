import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, relative } from "node:path";
import isPathInside from "is-path-inside";

import { isFsError } from "../yaml/fs-error";

export function hashBytes(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

function isInsideOrEqual(candidate: string, directory: string): boolean {
	return (
		relative(directory, candidate) === "" || isPathInside(candidate, directory)
	);
}

async function resolveNearestExistingAncestor(
	targetPath: string,
): Promise<string | null> {
	let current = dirname(targetPath);
	while (true) {
		try {
			return await realpath(current);
		} catch (error) {
			if (!isFsError(error, "ENOENT")) {
				return null;
			}
			const parent = dirname(current);
			if (parent === current) {
				return null;
			}
			current = parent;
		}
	}
}

function decodeUtf8Target(
	bytes: Buffer,
	relativePath: string,
): { success: true; content: string } | { success: false; message: string } {
	const content = bytes.toString("utf8");
	if (!Buffer.from(content, "utf8").equals(bytes)) {
		return {
			success: false,
			message: `Existing target "${relativePath}" is not valid UTF-8 and cannot be regenerated safely.`,
		};
	}
	return { success: true, content };
}

export type InspectExistingTargetResult =
	| {
			success: true;
			existedBefore: false;
			existingContent: undefined;
			baseRevision: null;
	  }
	| {
			success: true;
			existedBefore: true;
			existingContent: string;
			baseRevision: string;
	  }
	| {
			success: false;
			code: "INVALID_OUTPUT_PATH" | "PROTECTED_REGION_READ_FAILED";
			message: string;
	  };

export async function inspectExistingTemplateTarget(params: {
	absolutePath: string;
	relativePath: string;
	realRootDir: string;
	realFirewakeDir: string;
}): Promise<InspectExistingTargetResult> {
	const { absolutePath, relativePath, realRootDir, realFirewakeDir } = params;

	let info: Awaited<ReturnType<typeof lstat>>;
	try {
		info = await lstat(absolutePath);
	} catch (error) {
		if (isFsError(error, "ENOENT")) {
			const realAncestor = await resolveNearestExistingAncestor(absolutePath);
			if (
				realAncestor === null ||
				!isInsideOrEqual(realAncestor, realRootDir) ||
				isInsideOrEqual(realAncestor, realFirewakeDir)
			) {
				return {
					success: false,
					code: "INVALID_OUTPUT_PATH",
					message: `Output path "${relativePath}" resolves outside the allowed workspace directory via a symlinked parent.`,
				};
			}
			return {
				success: true,
				existedBefore: false,
				existingContent: undefined,
				baseRevision: null,
			};
		}
		return {
			success: false,
			code: "PROTECTED_REGION_READ_FAILED",
			message:
				error instanceof Error
					? `Could not inspect existing target "${relativePath}": ${error.message}`
					: `Could not inspect existing target "${relativePath}".`,
		};
	}

	if (info.isSymbolicLink()) {
		return {
			success: false,
			code: "INVALID_OUTPUT_PATH",
			message: `Output path "${relativePath}" is a symbolic link and cannot be read or overwritten.`,
		};
	}

	if (!info.isFile()) {
		return {
			success: false,
			code: "INVALID_OUTPUT_PATH",
			message: `Output path "${relativePath}" exists and is not a regular file.`,
		};
	}

	let realTarget: string;
	try {
		realTarget = await realpath(absolutePath);
	} catch (error) {
		return {
			success: false,
			code: "PROTECTED_REGION_READ_FAILED",
			message:
				error instanceof Error
					? `Could not resolve existing target "${relativePath}": ${error.message}`
					: `Could not resolve existing target "${relativePath}".`,
		};
	}

	if (
		!isPathInside(realTarget, realRootDir) ||
		isInsideOrEqual(realTarget, realFirewakeDir)
	) {
		return {
			success: false,
			code: "INVALID_OUTPUT_PATH",
			message: `Output path "${relativePath}" resolves outside the allowed workspace directory.`,
		};
	}

	try {
		const rawBytes = await readFile(realTarget);
		const decoded = decodeUtf8Target(rawBytes, relativePath);
		if (!decoded.success) {
			return {
				success: false,
				code: "PROTECTED_REGION_READ_FAILED",
				message: decoded.message,
			};
		}
		return {
			success: true,
			existedBefore: true,
			existingContent: decoded.content,
			baseRevision: hashBytes(rawBytes),
		};
	} catch (error) {
		return {
			success: false,
			code: "PROTECTED_REGION_READ_FAILED",
			message:
				error instanceof Error
					? `Could not read existing target "${relativePath}": ${error.message}`
					: `Could not read existing target "${relativePath}".`,
		};
	}
}

export type GenerationTargetRevision = {
	relativePath: string;
	absolutePath: string;
	baseRevision: string | null;
};

export type VerifyTargetUnchangedResult =
	| { success: true }
	| {
			success: false;
			code: "TARGET_FILE_CHANGED" | "WRITE_FAILED";
			message: string;
	  };

export async function verifyTargetUnchanged(
	target: GenerationTargetRevision,
): Promise<VerifyTargetUnchangedResult> {
	let info: Awaited<ReturnType<typeof lstat>> | null = null;
	try {
		info = await lstat(target.absolutePath);
	} catch (error) {
		if (!isFsError(error, "ENOENT")) {
			return {
				success: false,
				code: "WRITE_FAILED",
				message:
					error instanceof Error
						? `Could not verify "${target.relativePath}" before writing: ${error.message}`
						: `Could not verify "${target.relativePath}" before writing.`,
			};
		}
	}

	if (target.baseRevision === null) {
		if (info !== null) {
			return {
				success: false,
				code: "TARGET_FILE_CHANGED",
				message: `Target file "${target.relativePath}" was created after generation planning. Re-run generation to avoid overwriting changes.`,
			};
		}
		return { success: true };
	}

	if (info === null) {
		return {
			success: false,
			code: "TARGET_FILE_CHANGED",
			message: `Target file "${target.relativePath}" was removed after generation planning. Re-run generation to continue.`,
		};
	}

	if (info.isSymbolicLink() || !info.isFile()) {
		return {
			success: false,
			code: "TARGET_FILE_CHANGED",
			message: `Target file "${target.relativePath}" changed type after generation planning. Re-run generation to continue.`,
		};
	}

	try {
		const currentBytes = await readFile(target.absolutePath);
		if (hashBytes(currentBytes) !== target.baseRevision) {
			return {
				success: false,
				code: "TARGET_FILE_CHANGED",
				message: `Target file "${target.relativePath}" changed on disk after generation planning. Re-run generation to preserve the latest edits.`,
			};
		}
	} catch (error) {
		return {
			success: false,
			code: "WRITE_FAILED",
			message:
				error instanceof Error
					? `Could not read "${target.relativePath}" before writing: ${error.message}`
					: `Could not read "${target.relativePath}" before writing.`,
		};
	}

	return { success: true };
}
