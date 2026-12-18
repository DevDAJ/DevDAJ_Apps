export type ColorScheme = "light" | "dark";

const darkColors = {
  background: "#080b10",
  surface: "#0d121a",
  surfaceRaised: "#131a24",
  surfacePressed: "#192231",
  border: "#243043",
  borderStrong: "#344258",
  text: "#f4f7fb",
  textSecondary: "#b6c0ce",
  textMuted: "#8491a3",
  brand: "#3b82f6",
  brandPressed: "#2563eb",
  brandMuted: "#172a48",
  onBrand: "#07111f",
  success: "#34d399",
  warning: "#fbbf24",
  danger: "#fb7185",
  dangerSolid: "#e11d48",
  overlay: "rgba(2, 6, 12, 0.76)",
  shadow: "#000000",
  transparent: "transparent",
};

export type Colors = typeof darkColors;

/** Same roles on a light ground. Status colours are deep enough to carry white text and to read as text on white. */
const lightColors: Colors = {
  background: "#f5f7fb",
  surface: "#ffffff",
  surfaceRaised: "#ffffff",
  surfacePressed: "#e3e9f2",
  border: "#d9e1ec",
  borderStrong: "#c3cedd",
  text: "#0b1220",
  textSecondary: "#3d4a5c",
  textMuted: "#5f6c7e",
  brand: "#2563eb",
  brandPressed: "#1d4ed8",
  brandMuted: "#dbe7fd",
  onBrand: "#ffffff",
  success: "#047857",
  warning: "#b45309",
  danger: "#be123c",
  dangerSolid: "#be123c",
  overlay: "rgba(15, 23, 42, 0.45)",
  shadow: "#0b1220",
  transparent: "transparent",
};

/**
 * The active palette, swapped in place by applyColorScheme. Read it while rendering, never into a
 * module-level constant, or that value keeps the old scheme.
 */
export const colors: Colors = { ...darkColors };

let currentScheme: ColorScheme = "dark";

export function applyColorScheme(scheme: ColorScheme): void {
  if (scheme === currentScheme) return;
  currentScheme = scheme;
  Object.assign(colors, scheme === "dark" ? darkColors : lightColors);
}

export function colorScheme(): ColorScheme {
  return currentScheme;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  screen: 20,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const fontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 28,
} as const;

export const theme = { colors, spacing, radii, fontSizes } as const;
