import {
	matchCustomIdentifierLine,
	parseCustomIdentifierPattern,
} from "@firewake/sdk";

export type ProtectedRegionIssueCode =
	| "PROTECTED_REGION_DUPLICATE"
	| "PROTECTED_REGION_NESTED"
	| "PROTECTED_REGION_MALFORMED"
	| "PROTECTED_REGION_REMOVED";

export interface ProtectedRegionIssue {
	code: ProtectedRegionIssueCode;
	message: string;
}

export interface PlannedProtectedRegion {
	id: string;
	startMarker: string;
	endMarker: string;
	preserved: boolean;
}

interface TextLine {
	text: string;
	eol: string;
	lineNumber: number;
}

export interface ParsedProtectedRegion {
	id: string;
	startLineIndex: number;
	endLineIndex: number;
	startLineNumber: number;
	endLineNumber: number;
	startMarker: string;
	endMarker: string;
	body: string;
}

export type ParseProtectedRegionsResult =
	| {
			success: true;
			lines: TextLine[];
			regions: ParsedProtectedRegion[];
	  }
	| {
			success: false;
			issues: ProtectedRegionIssue[];
	  };

export type MergeProtectedRegionsResult =
	| {
			success: true;
			content: string;
			regions: PlannedProtectedRegion[];
	  }
	| {
			success: false;
			issues: ProtectedRegionIssue[];
	  };

function splitLinesPreservingEol(content: string): TextLine[] {
	if (content.length === 0) return [];
	const lines: TextLine[] = [];
	let start = 0;
	let lineNumber = 1;

	for (let i = 0; i < content.length; i++) {
		if (content[i] === "\n") {
			const hasCr = i > start && content[i - 1] === "\r";
			lines.push({
				text: content.slice(start, hasCr ? i - 1 : i),
				eol: hasCr ? "\r\n" : "\n",
				lineNumber,
			});
			start = i + 1;
			lineNumber++;
		}
	}

	if (start < content.length) {
		lines.push({
			text: content.slice(start),
			eol: "",
			lineNumber,
		});
	}

	return lines;
}

function joinLines(
	lines: readonly TextLine[],
	from: number,
	to: number,
): string {
	let output = "";
	for (let i = from; i < to; i++) {
		const line = lines[i];
		if (line !== undefined) {
			output += line.text + line.eol;
		}
	}
	return output;
}

export function parseProtectedRegions(
	content: string,
	patterns: { start: string; end: string },
	sourceLabel: string,
): ParseProtectedRegionsResult {
	const parsedStart = parseCustomIdentifierPattern(patterns.start);
	const parsedEnd = parseCustomIdentifierPattern(patterns.end);
	const lines = splitLinesPreservingEol(content);
	const regions: ParsedProtectedRegion[] = [];
	const seenIds = new Map<string, number>();

	const fail = (
		code: ProtectedRegionIssueCode,
		message: string,
	): ParseProtectedRegionsResult => ({
		success: false,
		issues: [{ code, message }],
	});

	let openRegion: {
		id: string;
		startLineIndex: number;
		startLineNumber: number;
		startMarker: string;
	} | null = null;

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index];
		if (line === undefined) continue;

		const startMatch = matchCustomIdentifierLine(line.text, parsedStart);
		const endMatch = matchCustomIdentifierLine(line.text, parsedEnd);

		if (startMatch.matched && endMatch.matched) {
			return fail(
				"PROTECTED_REGION_MALFORMED",
				`${sourceLabel}, line ${line.lineNumber}: marker line "${line.text.trim()}" matches both start and end patterns.`,
			);
		}

		if (!startMatch.matched && startMatch.invalidId !== undefined) {
			return fail(
				"PROTECTED_REGION_MALFORMED",
				`${sourceLabel}, line ${line.lineNumber}: invalid start marker identifier "${startMatch.invalidId}". Identifiers must start with a letter or digit and contain only letters, digits, ".", "_", ":", or "-".`,
			);
		}

		if (!endMatch.matched && endMatch.invalidId !== undefined) {
			return fail(
				"PROTECTED_REGION_MALFORMED",
				`${sourceLabel}, line ${line.lineNumber}: invalid end marker identifier "${endMatch.invalidId}". Identifiers must start with a letter or digit and contain only letters, digits, ".", "_", ":", or "-".`,
			);
		}

		if (startMatch.matched) {
			if (openRegion !== null) {
				return fail(
					"PROTECTED_REGION_NESTED",
					`${sourceLabel}, line ${line.lineNumber}: nested start marker for region "${startMatch.id}" inside open region "${openRegion.id}" (started on line ${openRegion.startLineNumber}).`,
				);
			}

			const previousLine = seenIds.get(startMatch.id);
			if (previousLine !== undefined) {
				return fail(
					"PROTECTED_REGION_DUPLICATE",
					`${sourceLabel}, line ${line.lineNumber}: duplicate protected region "${startMatch.id}" (already declared on line ${previousLine}).`,
				);
			}

			seenIds.set(startMatch.id, line.lineNumber);
			openRegion = {
				id: startMatch.id,
				startLineIndex: index,
				startLineNumber: line.lineNumber,
				startMarker: line.text.trim(),
			};
			continue;
		}

		if (endMatch.matched) {
			if (openRegion === null) {
				return fail(
					"PROTECTED_REGION_MALFORMED",
					`${sourceLabel}, line ${line.lineNumber}: unmatched end marker for region "${endMatch.id}" with no open start marker.`,
				);
			}

			if (openRegion.id !== endMatch.id) {
				return fail(
					"PROTECTED_REGION_MALFORMED",
					`${sourceLabel}, line ${line.lineNumber}: end marker for region "${endMatch.id}" does not match open region "${openRegion.id}" (started on line ${openRegion.startLineNumber}).`,
				);
			}

			regions.push({
				id: openRegion.id,
				startLineIndex: openRegion.startLineIndex,
				endLineIndex: index,
				startLineNumber: openRegion.startLineNumber,
				endLineNumber: line.lineNumber,
				startMarker: openRegion.startMarker,
				endMarker: line.text.trim(),
				body: joinLines(lines, openRegion.startLineIndex + 1, index),
			});
			openRegion = null;
		}
	}

	if (openRegion !== null) {
		return fail(
			"PROTECTED_REGION_MALFORMED",
			`${sourceLabel}, line ${openRegion.startLineNumber}: unclosed protected region "${openRegion.id}" is missing its end marker.`,
		);
	}

	return { success: true, lines, regions };
}

export function mergeProtectedRegions(params: {
	renderedContent: string;
	existingContent: string | undefined;
	patterns: { start: string; end: string };
	relativePath: string;
}): MergeProtectedRegionsResult {
	const { renderedContent, existingContent, patterns, relativePath } = params;

	const rendered = parseProtectedRegions(
		renderedContent,
		patterns,
		`Rendered template for "${relativePath}"`,
	);
	if (!rendered.success) {
		return rendered;
	}

	if (existingContent === undefined) {
		return {
			success: true,
			content: renderedContent,
			regions: rendered.regions.map((region) => ({
				id: region.id,
				startMarker: region.startMarker,
				endMarker: region.endMarker,
				preserved: false,
			})),
		};
	}

	const existing = parseProtectedRegions(
		existingContent,
		patterns,
		`Existing file "${relativePath}"`,
	);
	if (!existing.success) {
		return existing;
	}

	// Markerless existing file (first adoption or after user switches format without
	// migrating): overwrite cleanly with the newly rendered template and markers.
	if (existing.regions.length === 0) {
		return {
			success: true,
			content: renderedContent,
			regions: rendered.regions.map((region) => ({
				id: region.id,
				startMarker: region.startMarker,
				endMarker: region.endMarker,
				preserved: false,
			})),
		};
	}

	const renderedIds = new Set(rendered.regions.map((region) => region.id));
	for (const oldRegion of existing.regions) {
		if (!renderedIds.has(oldRegion.id)) {
			return {
				success: false,
				issues: [
					{
						code: "PROTECTED_REGION_REMOVED",
						message: `Existing file "${relativePath}" contains protected region "${oldRegion.id}" (lines ${oldRegion.startLineNumber}-${oldRegion.endLineNumber}), which is no longer present in the rendered template.`,
					},
				],
			};
		}
	}

	const existingById = new Map(
		existing.regions.map((region) => [region.id, region] as const),
	);

	let merged = "";
	let cursor = 0;
	const plannedRegions: PlannedProtectedRegion[] = [];

	for (const newRegion of rendered.regions) {
		merged += joinLines(rendered.lines, cursor, newRegion.startLineIndex + 1);

		const oldRegion = existingById.get(newRegion.id);
		if (oldRegion !== undefined) {
			merged += oldRegion.body;
			plannedRegions.push({
				id: newRegion.id,
				startMarker: newRegion.startMarker,
				endMarker: newRegion.endMarker,
				preserved: true,
			});
		} else {
			merged += newRegion.body;
			plannedRegions.push({
				id: newRegion.id,
				startMarker: newRegion.startMarker,
				endMarker: newRegion.endMarker,
				preserved: false,
			});
		}

		const endLine = rendered.lines[newRegion.endLineIndex];
		if (endLine !== undefined) {
			merged += endLine.text + endLine.eol;
		}
		cursor = newRegion.endLineIndex + 1;
	}

	merged += joinLines(rendered.lines, cursor, rendered.lines.length);

	return {
		success: true,
		content: merged,
		regions: plannedRegions,
	};
}
