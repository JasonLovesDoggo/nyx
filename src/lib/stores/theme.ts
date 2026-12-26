/*
 * Copyright (c) 2025. Jason Cameron
 * All Rights Reserved
 */

// The chosen palette, accent and background effect are applied and persisted by
// src/lib/client/site.js, which keeps its own copy of these lists.

export const accentColorNames = [
	'rosewater',
	'flamingo',
	'pink',
	'mauve',
	'red',
	'maroon',
	'peach',
	'yellow',
	'green',
	'teal',
	'sky',
	'sapphire',
	'blue',
	'lavender'
] as const;
export type AccentColorName = (typeof accentColorNames)[number];

export const paletteNames = ['latte', 'frappe', 'macchiato', 'mocha'] as const;
export type PaletteName = (typeof paletteNames)[number];

export function getRandomAccentColor() {
	return accentColorNames[Math.floor(Math.random() * accentColorNames.length)];
}
