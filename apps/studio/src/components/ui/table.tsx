import { cn } from "cn";
import { Search, X } from "lucide-react";
import type * as React from "react";

function Table({ className, ...props }: React.ComponentProps<"table">) {
	return (
		<div
			data-slot="table-container"
			className="relative w-full overflow-x-auto rounded-xl border bg-card"
		>
			<table
				data-slot="table"
				className={cn("w-full caption-bottom text-left text-sm", className)}
				{...props}
			/>
		</div>
	);
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
	return (
		<thead
			data-slot="table-header"
			className={cn("border-b bg-surface/80 [&_tr]:border-b-0", className)}
			{...props}
		/>
	);
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
	return (
		<tbody
			data-slot="table-body"
			className={cn("[&_tr:last-child]:border-0", className)}
			{...props}
		/>
	);
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
	return (
		<tr
			data-slot="table-row"
			className={cn(
				"border-b border-border/70 transition-colors hover:bg-muted/35",
				className,
			)}
			{...props}
		/>
	);
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
	return (
		<th
			data-slot="table-head"
			className={cn(
				"h-9 px-4 align-middle text-[11px] font-medium tracking-wider whitespace-nowrap text-muted-foreground uppercase",
				className,
			)}
			{...props}
		/>
	);
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
	return (
		<td
			data-slot="table-cell"
			className={cn("px-4 py-3 align-middle", className)}
			{...props}
		/>
	);
}

function TableSearch({
	value,
	onChange,
	placeholder = "Filter by name…",
	ariaLabel,
	className,
}: {
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	ariaLabel: string;
	className?: string;
}) {
	return (
		<div className={cn("relative w-full sm:w-60", className)}>
			<Search
				className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
				aria-hidden="true"
			/>
			<input
				type="text"
				value={value}
				onChange={(event) => onChange(event.currentTarget.value)}
				onKeyDown={(event) => {
					if (event.key === "Escape" && value) {
						event.stopPropagation();
						onChange("");
					}
				}}
				placeholder={placeholder}
				aria-label={ariaLabel}
				className="h-8 w-full rounded-lg border border-input bg-card pr-7 pl-8 text-xs text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
			/>
			{value && (
				<button
					type="button"
					onClick={() => onChange("")}
					aria-label="Clear search"
					className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
				>
					<X className="size-3" aria-hidden="true" />
				</button>
			)}
		</div>
	);
}

export {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	TableSearch,
};
