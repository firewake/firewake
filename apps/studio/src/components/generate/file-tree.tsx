import type { GeneratedFileSummary } from "@firewake/core";
import {
	ChevronRight,
	FileCode2,
	Folder,
	FolderOpen,
	Image as ImageIcon,
} from "lucide-react";
import { Collapsible } from "radix-ui";

export interface FileTreeDirectoryNode {
	kind: "directory";
	name: string;
	path: string;
	fileCount: number;
	children: FileTreeNode[];
}

export interface FileTreeFileNode {
	kind: "file";
	name: string;
	path: string;
	file: GeneratedFileSummary;
}

export type FileTreeNode = FileTreeDirectoryNode | FileTreeFileNode;

interface MutableDirectory {
	name: string;
	path: string;
	directories: Map<string, MutableDirectory>;
	files: FileTreeFileNode[];
}

function finalizeDirectory(dir: MutableDirectory): FileTreeDirectoryNode {
	const childDirs = Array.from(dir.directories.values())
		.sort((left, right) => left.name.localeCompare(right.name, "en"))
		.map(finalizeDirectory);
	const childFiles = [...dir.files].sort((left, right) =>
		left.name.localeCompare(right.name, "en"),
	);

	const fileCount =
		childFiles.length +
		childDirs.reduce((total, subDir) => total + subDir.fileCount, 0);

	return {
		kind: "directory",
		name: dir.name,
		path: dir.path,
		fileCount,
		children: [...childDirs, ...childFiles],
	};
}

export function buildFileTree(
	files: readonly GeneratedFileSummary[],
): FileTreeNode[] {
	const root: MutableDirectory = {
		name: "",
		path: "",
		directories: new Map(),
		files: [],
	};

	for (const file of files) {
		const segments = file.relativePath.split("/").filter(Boolean);
		if (segments.length === 0) continue;

		let current = root;
		for (let i = 0; i < segments.length - 1; i++) {
			const segment = segments[i] ?? "";
			const dirPath = segments.slice(0, i + 1).join("/");
			let next = current.directories.get(segment);
			if (!next) {
				next = {
					name: segment,
					path: dirPath,
					directories: new Map(),
					files: [],
				};
				current.directories.set(segment, next);
			}
			current = next;
		}

		current.files.push({
			kind: "file",
			name: segments[segments.length - 1] ?? file.relativePath,
			path: file.relativePath,
			file,
		});
	}

	return finalizeDirectory(root).children;
}

export function collectDirectoryPaths(
	nodes: readonly FileTreeNode[],
): string[] {
	const paths: string[] = [];
	for (const node of nodes) {
		if (node.kind === "directory") {
			paths.push(node.path);
			paths.push(...collectDirectoryPaths(node.children));
		}
	}
	return paths;
}

export function FileStatusBadge({
	existedBefore,
	mode,
}: {
	existedBefore: boolean;
	mode: "plan" | "result";
}) {
	if (!existedBefore) {
		return (
			<span className="inline-flex shrink-0 items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
				{mode === "result" ? "Inserted" : "Insert"}
			</span>
		);
	}

	return (
		<span className="inline-flex shrink-0 items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-sky-700 uppercase dark:text-sky-400">
			{mode === "result" ? "Updated" : "Update"}
		</span>
	);
}

function TreeNodeItem({
	node,
	depth,
	mode,
	collapsedDirs,
	selectedPath,
	onToggleDir,
	onSelectFile,
}: {
	node: FileTreeNode;
	depth: number;
	mode: "plan" | "result";
	collapsedDirs: ReadonlySet<string>;
	selectedPath?: string | undefined;
	onToggleDir: (path: string) => void;
	onSelectFile: (file: GeneratedFileSummary) => void;
}) {
	if (node.kind === "directory") {
		const isOpen = !collapsedDirs.has(node.path);
		return (
			<Collapsible.Root
				open={isOpen}
				onOpenChange={() => onToggleDir(node.path)}
			>
				<Collapsible.Trigger
					type="button"
					className="group flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/60"
				>
					<span className="flex min-w-0 items-center gap-1.5">
						<ChevronRight
							className={`size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ${
								isOpen ? "rotate-90" : ""
							}`}
							aria-hidden="true"
						/>
						{isOpen ? (
							<FolderOpen
								className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
								aria-hidden="true"
							/>
						) : (
							<Folder
								className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
								aria-hidden="true"
							/>
						)}
						<span className="truncate font-mono font-medium text-foreground">
							{node.name}
						</span>
					</span>
					<span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
						{node.fileCount}
					</span>
				</Collapsible.Trigger>

				<Collapsible.Content
					className={`mt-0.5 space-y-0.5 border-l border-border/70 pl-2.5 ${
						depth === 0 ? "ml-3.5" : "ml-3"
					}`}
				>
					{node.children.map((child) => (
						<TreeNodeItem
							key={child.path}
							node={child}
							depth={depth + 1}
							mode={mode}
							collapsedDirs={collapsedDirs}
							selectedPath={selectedPath}
							onToggleDir={onToggleDir}
							onSelectFile={onSelectFile}
						/>
					))}
				</Collapsible.Content>
			</Collapsible.Root>
		);
	}

	const isSelected = selectedPath === node.path;

	return (
		<button
			type="button"
			onClick={() => onSelectFile(node.file)}
			aria-current={isSelected ? "true" : undefined}
			className={`group flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
				isSelected
					? "bg-brand/10 text-foreground ring-1 ring-brand/30"
					: "text-foreground/85 hover:bg-muted/60"
			}`}
		>
			<span className="flex min-w-0 items-center gap-2 pl-4">
				{node.file.kind === "asset" ? (
					<ImageIcon
						className={`size-3.5 shrink-0 ${
							isSelected
								? "text-brand"
								: "text-muted-foreground group-hover:text-foreground"
						}`}
						aria-hidden="true"
					/>
				) : (
					<FileCode2
						className={`size-3.5 shrink-0 ${
							isSelected
								? "text-brand"
								: "text-muted-foreground group-hover:text-foreground"
						}`}
						aria-hidden="true"
					/>
				)}
				<span className="truncate font-mono">{node.name}</span>
			</span>
			<span className="flex shrink-0 items-center gap-1.5">
				<span className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
					{node.file.templateId}
				</span>
				<FileStatusBadge existedBefore={node.file.existedBefore} mode={mode} />
			</span>
		</button>
	);
}

export function GenerationFileTree({
	nodes,
	mode,
	collapsedDirs,
	selectedPath,
	onToggleDir,
	onSelectFile,
}: {
	nodes: readonly FileTreeNode[];
	mode: "plan" | "result";
	collapsedDirs: ReadonlySet<string>;
	selectedPath?: string | undefined;
	onToggleDir: (path: string) => void;
	onSelectFile: (file: GeneratedFileSummary) => void;
}) {
	return (
		<div className="space-y-0.5" role="tree" aria-label="Generated files tree">
			{nodes.map((node) => (
				<TreeNodeItem
					key={node.path}
					node={node}
					depth={0}
					mode={mode}
					collapsedDirs={collapsedDirs}
					selectedPath={selectedPath}
					onToggleDir={onToggleDir}
					onSelectFile={onSelectFile}
				/>
			))}
		</div>
	);
}
