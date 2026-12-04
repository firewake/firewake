import { useRouter } from "@tanstack/react-router";
import { CircleAlert, RotateCw } from "lucide-react";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function WorkspaceIssues({
	issues,
}: {
	issues: ReadonlyArray<{ message: string }>;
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
		<div className="space-y-4">
			<Alert variant="destructive">
				<CircleAlert aria-hidden="true" />
				<AlertTitle>Workspace validation failed</AlertTitle>
				<AlertDescription className="min-w-0 wrap-anywhere">
					<ul className="list-disc space-y-1 pl-4">
						{[...new Set(issues.map(({ message }) => message))].map(
							(message) => (
								<li key={message}>{message}</li>
							),
						)}
					</ul>
					<p>Fix the YAML file locally and reload the configuration.</p>
				</AlertDescription>
			</Alert>
			<Button
				variant="outline"
				disabled={loading}
				onClick={() => void reload()}
			>
				<RotateCw aria-hidden="true" />
				{loading ? "Reloading…" : "Reload configuration"}
			</Button>
			{reloadFailed && <p role="alert">Could not reload the configuration.</p>}
		</div>
	);
}
