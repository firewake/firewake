export function startStudio(options: {
	projectRoot: string;
	port: number;
}): Promise<{
	url: string;
	closed: Promise<void>;
	close(): void;
}>;
