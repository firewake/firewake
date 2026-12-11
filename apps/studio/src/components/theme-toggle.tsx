import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";

export type ThemeMode = "system" | "light" | "dark";

const STORAGE_KEY = "firewake-studio-theme";

function applyTheme(mode: ThemeMode) {
	const root = document.documentElement;
	const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
	const isDark = mode === "dark" || (mode === "system" && prefersDark);
	root.classList.toggle("dark", isDark);
}

export const themeInitScript = `(function(){try{var k='${STORAGE_KEY}';var m=localStorage.getItem(k);var d=m==='dark'||(m!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

const options = [
	{ value: "light", label: "Light theme", Icon: Sun },
	{ value: "dark", label: "Dark theme", Icon: Moon },
	{ value: "system", label: "System theme", Icon: Monitor },
] as const;

export function ThemeToggle() {
	const [mode, setMode] = useState<ThemeMode>("system");

	useEffect(() => {
		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (stored === "light" || stored === "dark" || stored === "system") {
				setMode(stored);
			}
		} catch {
			// Ignore storage errors in restricted contexts.
		}
	}, []);

	useEffect(() => {
		applyTheme(mode);
		if (mode !== "system") return;

		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const handleChange = () => applyTheme("system");
		media.addEventListener("change", handleChange);
		return () => media.removeEventListener("change", handleChange);
	}, [mode]);

	function select(next: ThemeMode) {
		setMode(next);
		try {
			localStorage.setItem(STORAGE_KEY, next);
		} catch {
			// Ignore storage errors.
		}
	}

	return (
		<fieldset
			aria-label="Theme"
			className="inline-flex items-center rounded-lg border border-border/80 bg-background/70 p-0.5"
		>
			{options.map(({ value, label, Icon }) => {
				const active = mode === value;
				return (
					<Tooltip key={value}>
						<TooltipTrigger asChild>
							<button
								type="button"
								aria-pressed={active}
								aria-label={label}
								onClick={() => select(value)}
								className={`inline-flex size-6 items-center justify-center rounded-md transition-colors ${
									active
										? "bg-muted text-foreground shadow-2xs"
										: "text-muted-foreground hover:text-foreground"
								}`}
							>
								<Icon className="size-3.5" aria-hidden="true" />
							</button>
						</TooltipTrigger>
						<TooltipContent side="top">{label}</TooltipContent>
					</Tooltip>
				);
			})}
		</fieldset>
	);
}
