import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export function DeleteModelDialog({
	modelName,
	incomingRefs,
	busy,
	open,
	onOpenChange,
	onConfirm,
}: {
	modelName: string | undefined;
	incomingRefs: readonly string[];
	busy: boolean;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onConfirm: () => void;
}) {
	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen && busy) return;
				onOpenChange(nextOpen);
			}}
		>
			<DialogContent>
				{modelName && (
					<>
						<DialogHeader>
							<DialogTitle>Delete &ldquo;{modelName}&rdquo;?</DialogTitle>
							<DialogDescription>
								Removes{" "}
								<code className="text-xs">
									firewake/models/{modelName}.yaml
								</code>
								.
							</DialogDescription>
						</DialogHeader>

						{incomingRefs.length > 0 && (
							<div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200">
								<AlertTriangle
									className="mt-0.5 size-4 shrink-0"
									aria-hidden="true"
								/>
								<div className="space-y-1">
									<p className="font-medium">Referenced by other models</p>
									<p className="font-mono opacity-90">
										{incomingRefs.join(", ")}
									</p>
								</div>
							</div>
						)}

						<DialogFooter>
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								onClick={() => onOpenChange(false)}
							>
								Cancel
							</Button>
							<Button
								type="button"
								variant="destructive"
								disabled={busy}
								onClick={onConfirm}
							>
								{busy ? "Deleting…" : "Delete"}
							</Button>
						</DialogFooter>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}
