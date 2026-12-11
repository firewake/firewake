import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, GitBranch, RotateCw } from "lucide-react";
import { useState } from "react";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { getWorkspaceGit } from "@/workspace.functions";
import type { WorkspaceGit as GitSnapshot } from "@/workspace-git.server";

export function WorkspaceGit({
	initialSnapshot,
}: {
	initialSnapshot: GitSnapshot;
}) {
	const readGit = useServerFn(getWorkspaceGit);
	const [snapshot, setSnapshot] = useState<GitSnapshot>(initialSnapshot);
	const [refreshing, setRefreshing] = useState(false);

	async function refresh() {
		if (refreshing) return;
		setRefreshing(true);
		try {
			setSnapshot(await readGit());
		} catch {
			setSnapshot({ state: "unavailable" });
		} finally {
			setRefreshing(false);
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
			<span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
				<GitBranch className="size-3.5" aria-hidden="true" />
				Git
			</span>

			{snapshot.state === "repository" ? (
				<>
					<span className="inline-flex items-center rounded-md border border-border/80 bg-surface px-2 py-0.5 font-mono text-xs font-medium text-foreground">
						{"branch" in snapshot.head
							? snapshot.head.branch
							: `HEAD · ${snapshot.head.commit}`}
					</span>

					{"name" in snapshot.remote ? (
						<Remote address={snapshot.remote.address} />
					) : snapshot.remote.names.length > 0 ? (
						<span className="text-xs text-muted-foreground">
							Remotes: {snapshot.remote.names.join(", ")}
						</span>
					) : (
						<span className="text-xs text-muted-foreground">
							No remote configured
						</span>
					)}
				</>
			) : (
				<span className="text-xs text-muted-foreground">
					{snapshot.state === "no-repository"
						? "No repository at project root"
						: "Git unavailable"}
				</span>
			)}

			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						aria-label="Refresh Git information"
						disabled={refreshing}
						onClick={() => void refresh()}
						className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
					>
						<RotateCw
							className={`size-3.5 ${refreshing ? "motion-safe:animate-spin" : ""}`}
							aria-hidden="true"
						/>
					</button>
				</TooltipTrigger>
				<TooltipContent side="bottom">Refresh Git information</TooltipContent>
			</Tooltip>
		</div>
	);
}

function Remote({
	address,
}: {
	address: { label: string; href?: string } | undefined;
}) {
	if (!address?.href) {
		return (
			<span className="text-xs text-muted-foreground wrap-anywhere">
				{address?.label ?? "No web address"}
			</span>
		);
	}

	return (
		<a
			href={address.href}
			target="_blank"
			rel="noreferrer"
			className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-foreground/85 underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground/60"
			aria-label={`${address.label} (opens in a new tab)`}
		>
			<span className="wrap-anywhere">{address.label}</span>
			<ExternalLink
				className="size-3 shrink-0 text-muted-foreground"
				aria-hidden="true"
			/>
		</a>
	);
}
