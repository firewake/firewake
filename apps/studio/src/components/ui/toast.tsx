import { CheckCircle2, CircleAlert, X } from "lucide-react";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

type ToastVariant = "success" | "error";

interface ToastItem {
	id: number;
	variant: ToastVariant;
	message: string;
}

interface ToastContextValue {
	success: (message: string) => void;
	error: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
	const [items, setItems] = useState<ToastItem[]>([]);
	const nextId = useRef(1);
	const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

	const dismiss = useCallback((id: number) => {
		const timer = timers.current.get(id);
		if (timer !== undefined) {
			clearTimeout(timer);
			timers.current.delete(id);
		}
		setItems((prev) => prev.filter((item) => item.id !== id));
	}, []);

	const push = useCallback(
		(variant: ToastVariant, message: string) => {
			const id = nextId.current++;
			setItems((prev) => [...prev.slice(-3), { id, variant, message }]);
			const duration = variant === "error" ? 6000 : 4000;
			const timer = setTimeout(() => dismiss(id), duration);
			timers.current.set(id, timer);
		},
		[dismiss],
	);

	useEffect(() => {
		const activeTimers = timers.current;
		return () => {
			for (const timer of activeTimers.values()) {
				clearTimeout(timer);
			}
			activeTimers.clear();
		};
	}, []);

	const api = useMemo<ToastContextValue>(
		() => ({
			success: (message) => push("success", message),
			error: (message) => push("error", message),
		}),
		[push],
	);

	return (
		<ToastContext.Provider value={api}>
			{children}
			{items.length > 0 && (
				<div
					aria-live="polite"
					className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-2"
				>
					{items.map((item) => (
						<div
							key={item.id}
							role={item.variant === "error" ? "alert" : "status"}
							className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-popover px-3.5 py-3 text-sm text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-150 ${
								item.variant === "error"
									? "border-destructive/35"
									: "border-emerald-500/30"
							}`}
						>
							{item.variant === "error" ? (
								<CircleAlert
									className="mt-0.5 size-4 shrink-0 text-destructive"
									aria-hidden="true"
								/>
							) : (
								<CheckCircle2
									className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
									aria-hidden="true"
								/>
							)}
							<p className="min-w-0 flex-1 leading-snug wrap-anywhere">
								{item.message}
							</p>
							<button
								type="button"
								aria-label="Dismiss notification"
								onClick={() => dismiss(item.id)}
								className="-mt-0.5 -mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
							>
								<X className="size-3.5" aria-hidden="true" />
							</button>
						</div>
					))}
				</div>
			)}
		</ToastContext.Provider>
	);
}

export function useToast(): ToastContextValue {
	const context = useContext(ToastContext);
	if (!context) {
		throw new Error("useToast must be used within a ToastProvider.");
	}
	return context;
}
