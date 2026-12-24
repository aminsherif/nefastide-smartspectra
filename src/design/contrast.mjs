/**
 * Contrast helpers for the Kindib colour tokens.
 * WCAG relative luminance, not a camera or scoring rule.
 */

/**
 * @param {string} hex
 */
function luminance(hex) {
  const body = String(hex).replace("#", "");
  const channels = [0, 2, 4].map((start) => {
    const value = Number.parseInt(body.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/**
 * @param {string} a
 * @param {string} b
 */
export function contrast(a, b) {
  const left = luminance(a);
  const right = luminance(b);
  const hi = Math.max(left, right);
  const lo = Math.min(left, right);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Every pair of theme colors that a person has to read or find, and the least
 * contrast it needs: 4.5 for words of any size, 3 for edges, marks and focus rings.
 * @type {readonly { on: readonly ("paper" | "panel" | "raised" | "accent" | "track" | "canvasBg")[], ink: "ink" | "muted" | "accent" | "accentInk" | "line" | "canvasInk" | "canvasAccent" | "canvasMuted", least: number, use: string }[]}
 */
export const CONTRAST_PAIRS = Object.freeze([
  { ink: "ink", on: ["paper", "panel", "raised"], least: 4.5, use: "words" },
  { ink: "muted", on: ["paper", "panel", "raised"], least: 4.5, use: "words" },
  { ink: "accent", on: ["paper", "panel", "raised"], least: 4.5, use: "words and focus rings" },
  { ink: "accentInk", on: ["accent"], least: 4.5, use: "words on a filled button" },
  { ink: "line", on: ["paper", "panel"], least: 3, use: "edges of controls" },
  { ink: "ink", on: ["track"], least: 3, use: "the diamond on a meter" },
  { ink: "accent", on: ["track"], least: 3, use: "the filled part of a meter" },
  { ink: "canvasInk", on: ["canvasBg"], least: 4.5, use: "words on the preview and chart" },
  { ink: "canvasMuted", on: ["canvasBg"], least: 4.5, use: "words on the chart" },
  { ink: "canvasAccent", on: ["canvasBg"], least: 4.5, use: "words and lines on the chart" },
]);
