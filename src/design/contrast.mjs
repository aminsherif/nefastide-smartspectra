/**
 * Contrast helpers for the BrowsUp colour tokens.
 * WCAG relative luminance, not a camera or scoring rule.
 */

/**
 * @param {string} hex
 */
export function luminance(hex) {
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
