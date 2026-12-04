import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, GitBranch, RotateCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { getWorkspaceGit } from "@/workspace.functions";
import type { WorkspaceGit as GitSnapshot } from "@/workspace-git.server";

export function WorkspaceGit() {
	const readGit = useServerFn(getWorkspaceGit);
	const [snapshot, setSnapshot] = useState<GitSnapshot>();
	const busy = snapshot === undefined;

	const load = useCallback(async () => {
		try {
			setSnapshot(await readGit());
		} catch {
			setSnapshot({ state: "unavailable" });
		}
	}, [readGit]);

	useEffect(() => {
		void load();
	}, [load]);

	return (
		<Card className="min-w-0">
			<CardHeader>
				<div className="flex items-center justify-between gap-3">
					<CardTitle className="flex items-center gap-2">
						<GitBranch
							className="size-4 text-muted-foreground"
							aria-hidden="true"
						/>
						Version control
					</CardTitle>
					<Button
						type="button"
						size="icon-sm"
						variant="ghost"
						aria-label="Refresh Git information"
						title="Refresh Git information"
						aria-disabled={busy}
						onClick={() => {
							if (busy) return;
							setSnapshot(undefined);
							void load();
						}}
					>
						<RotateCw
							className={busy ? "motion-safe:animate-spin" : undefined}
							aria-hidden="true"
						/>
					</Button>
				</div>
				<CardDescription>Local Git repository</CardDescription>
			</CardHeader>
			<CardContent aria-live="polite">
				{snapshot?.state === "repository" ? (
					<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-3 text-sm">
						<dt className="text-muted-foreground">Branch</dt>
						<dd className="wrap-anywhere">
							{"branch" in snapshot.head ? (
								<code>{snapshot.head.branch}</code>
							) : (
								<>
									Detached HEAD · <code>{snapshot.head.commit}</code>
								</>
							)}
						</dd>
						<dt className="text-muted-foreground">Repository</dt>
						<dd className="wrap-anywhere">
							{"name" in snapshot.remote ? (
								<Remote address={snapshot.remote.address} />
							) : snapshot.remote.names.length ? (
								<>Remotes: {snapshot.remote.names.join(", ")}</>
							) : (
								"No remote configured"
							)}
						</dd>
					</dl>
				) : (
					<p className="text-sm text-muted-foreground">
						{busy
							? "Reading Git information…"
							: snapshot.state === "no-repository"
								? "No Git repository at the project root."
								: "Git information is unavailable."}
					</p>
				)}
			</CardContent>
		</Card>
	);
}

function Remote({
	address,
}: {
	address: { label: string; href?: string } | undefined;
}) {
	if (!address?.href) return address?.label ?? "No web address";

	return (
		<a
			href={address.href}
			target="_blank"
			rel="noreferrer"
			className="rounded-sm font-medium underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-current"
			aria-label={`${address.label} (opens in a new tab)`}
		>
			{address.label}{" "}
			<ExternalLink className="inline size-3" aria-hidden="true" />
		</a>
	);
}
