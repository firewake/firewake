import { useRouter } from "@tanstack/react-router";
import { CircleAlert, RotateCw } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function WorkspaceIssues({
	issues,
	title = "Workspace validation failed",
	hint = "Fix the YAML file locally and reload the configuration.",
	reloadLabel = "Reload configuration",
}: {
	issues: ReadonlyArray<{ message: string }>;
	title?: string;
	hint?: string;
	reloadLabel?: string;
}) {
	const router = useRouter();
	const [loading, setLoading] = useState(false);
	const [reloadFailed, setReloadFailed] = useState(false);

	async function reload() {
		setLoading(true);
		setReloadFailed(false);
		try {
			await router.invalidate({ sync: true });
		} catch {
			setReloadFailed(true);
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="max-w-3xl space-y-4">
			<Alert
				variant="destructive"
				className="border-destructive/30 bg-destructive/5 px-4 py-3.5"
			>
				<CircleAlert aria-hidden="true" />
				<AlertTitle>{title}</AlertTitle>
				<AlertDescription className="min-w-0 space-y-2 wrap-anywhere">
					<ul className="list-disc space-y-1 pl-4">
						{[...new Set(issues.map(({ message }) => message))].map(
							(message) => (
								<li key={message}>{message}</li>
							),
						)}
					</ul>
					<p className="text-xs opacity-85">{hint}</p>
				</AlertDescription>
			</Alert>
			<div className="flex flex-wrap items-center gap-3">
				<Button
					variant="outline"
					size="sm"
					disabled={loading}
					onClick={() => void reload()}
				>
					<RotateCw
						className={loading ? "motion-safe:animate-spin" : undefined}
						aria-hidden="true"
					/>
					{loading ? "Reloading…" : reloadLabel}
				</Button>
				{reloadFailed && (
					<p role="alert" className="text-sm text-destructive">
						Could not reload the configuration.
					</p>
				)}
			</div>
		</div>
	);
}
