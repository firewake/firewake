import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, CircleCheck, FileCode2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { WorkspaceGit } from "@/components/workspace-git";
import { WorkspaceIssues } from "@/components/workspace-issues";
import { Route as RootRoute } from "./__root";

export const Route = createFileRoute("/")({
	component: Dashboard,
});

function Dashboard() {
	const workspace = RootRoute.useLoaderData();
	const activeTypePlugin = workspace.success
		? workspace.plugins.find((plugin) => plugin.isActiveType)
		: undefined;

	return (
		<div className="space-y-7">
			<header className="space-y-2">
				<p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
					Workspace
				</p>
				<h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
					Dashboard
				</h1>
				<p className="text-muted-foreground">
					Overview of your local Firewake project.
				</p>
			</header>
			{!workspace.success && <WorkspaceIssues issues={workspace.issues} />}
			<div className="grid items-start gap-4 lg:grid-cols-2">
				<Card className="min-w-0">
					<CardHeader>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<CardTitle className="flex items-center gap-2">
								<FileCode2
									className="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
								Project configuration
							</CardTitle>
							{workspace.success && (
								<div className="flex items-center gap-1.5">
									<Badge variant="outline">
										<span className="sr-only">Schema version </span>v
										{workspace.config.schemaVersion}
									</Badge>
									<Badge className="bg-green-100 text-green-800">
										<CircleCheck aria-hidden="true" />
										Valid
									</Badge>
								</div>
							)}
						</div>
						<CardDescription>
							<code className="wrap-anywhere">firewake/firewake.yaml</code>
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-5">
						{workspace.success && (
							<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-3 text-sm">
								<dt className="text-muted-foreground">Project name</dt>
								<dd className="font-medium wrap-anywhere">
									{workspace.config.name}
								</dd>
								<dt className="text-muted-foreground">Project type</dt>
								<dd className="flex flex-wrap items-center gap-2 wrap-anywhere">
									{workspace.config.type ? (
										<>
											<span className="font-medium">
												{activeTypePlugin?.displayName ?? workspace.config.type}
											</span>
											{activeTypePlugin?.displayName && (
												<code className="text-xs text-muted-foreground">
													{workspace.config.type}
												</code>
											)}
											{activeTypePlugin && (
												<Badge variant="secondary">
													v
													{activeTypePlugin.installedVersion ??
														activeTypePlugin.declaredVersion}
												</Badge>
											)}
										</>
									) : (
										<span className="text-muted-foreground">None</span>
									)}
								</dd>
								<dt className="text-muted-foreground">Plugins</dt>
								<dd className="flex flex-wrap items-center gap-2">
									{workspace.pluginIssues.length > 0 ? (
										<Badge variant="destructive">Invalid configuration</Badge>
									) : (
										<>
											<span>{workspace.plugins.length} configured</span>
											{workspace.needsInstall && (
												<Badge variant="outline">Install required</Badge>
											)}
										</>
									)}
								</dd>
							</dl>
						)}
						<div className="flex flex-wrap gap-4">
							<Link
								to="/project"
								className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline-offset-4 hover:underline"
							>
								View project details
								<ArrowUpRight className="size-3.5" aria-hidden="true" />
							</Link>
							<Link
								to="/plugins"
								className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline-offset-4 hover:underline"
							>
								Manage plugins
								<ArrowUpRight className="size-3.5" aria-hidden="true" />
							</Link>
						</div>
					</CardContent>
				</Card>
				<WorkspaceGit />
			</div>
		</div>
	);
}
