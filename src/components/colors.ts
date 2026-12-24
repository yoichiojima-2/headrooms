/* The palette lives in styles.css as custom properties. Drawings refer to it by name. */

export const COLORS = {
  well: "var(--well)",
  ink: "var(--ink)",
  muted: "var(--muted)",
  warm: "var(--warm)",
  deep: "var(--deep)",
} as const;

/** One per band, largest first: dusk, from lilac up to pale gold. */
export const BAND_COLORS = ["var(--b1)", "var(--b2)", "var(--b3)", "var(--b4)", "var(--b5)", "var(--b6)"] as const;
