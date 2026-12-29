export const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export const IMAGE_EXTENSION_PATTERN = /^\.[a-z0-9]{1,10}$/;

export const DEFAULT_IMAGE_ACCEPT = [
	".png",
	".svg",
	".webp",
	".jpg",
	".jpeg",
	".ico",
] as const;

export function isValidHexColor(value: string): boolean {
	return HEX_COLOR_PATTERN.test(value);
}
