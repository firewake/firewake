import {
	createRootRoute,
	HeadContent,
	Link,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import {
	Blocks,
	Database,
	Flame,
	FolderOpen,
	LayoutDashboard,
} from "lucide-react";

import appCss from "../styles.css?url";
import { getWorkspace } from "../workspace.functions";

export const Route = createRootRoute({
	loader: () => getWorkspace(),
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Firewake Studio",
			},
		],
		links: [
			{
				rel: "stylesheet",
				href: appCss,
			},
		],
	}),
	component: StudioLayout,
	shellComponent: RootDocument,
});

const navigation = [
	{ to: "/", label: "Dashboard", Icon: LayoutDashboard },
	{ to: "/project", label: "Project", Icon: FolderOpen },
	{ to: "/models", label: "Models", Icon: Database },
	{ to: "/plugins", label: "Plugins", Icon: Blocks },
] as const;

function StudioLayout() {
	return (
		<div className="min-h-svh bg-stone-50 md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
			<a
				href="#studio-content"
				className="sr-only z-10 rounded-md bg-background p-3 focus:not-sr-only focus:absolute"
			>
				Skip to content
			</a>
			<aside className="border-b bg-background px-4 py-4 md:sticky md:top-0 md:h-svh md:border-r md:border-b-0 md:px-5 md:py-7">
				<Link to="/" className="inline-flex items-center gap-2.5 font-semibold">
					<span className="grid size-8 place-items-center rounded-lg border border-orange-200 bg-orange-50 text-orange-800">
						<Flame className="size-4" aria-hidden="true" />
					</span>
					Firewake Studio
				</Link>
				<nav
					aria-label="Workspace"
					className="mt-4 flex gap-1 md:mt-8 md:flex-col"
				>
					{navigation.map(({ to, label, Icon }) => (
						<Link
							key={to}
							to={to}
							activeOptions={{ exact: true }}
							className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
						>
							<Icon className="size-4" aria-hidden="true" />
							{label}
						</Link>
					))}
				</nav>
			</aside>
			<main
				id="studio-content"
				tabIndex={-1}
				className="mx-auto w-full max-w-5xl min-w-0 px-4 py-8 sm:px-8 md:py-12 lg:px-12"
			>
				<Outlet />
			</main>
		</div>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}

				<Scripts />
			</body>
		</html>
	);
}
