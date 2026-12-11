import {
	createRootRoute,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { StudioSidebar } from "@/components/studio-sidebar";
import { themeInitScript } from "@/components/theme-toggle";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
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

function StudioLayout() {
	const workspace = Route.useLoaderData();

	return (
		<TooltipProvider delayDuration={200}>
			<ToastProvider>
				<div className="min-h-svh bg-background md:grid md:grid-cols-[15.5rem_minmax(0,1fr)]">
					<a
						href="#studio-content"
						className="sr-only z-50 rounded-md bg-background p-3 focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:ring-2 focus:ring-ring"
					>
						Skip to content
					</a>
					<StudioSidebar workspace={workspace} />
					<main
						id="studio-content"
						tabIndex={-1}
						className="mx-auto w-full max-w-[1440px] min-w-0 px-5 py-7 outline-none sm:px-8 lg:px-12 lg:py-9"
					>
						<Outlet />
					</main>
				</div>
			</ToastProvider>
		</TooltipProvider>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<HeadContent />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: Static pre-paint theme script prevents light/dark flash */}
				<script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
			</head>
			<body>
				{children}

				<Scripts />
			</body>
		</html>
	);
}
