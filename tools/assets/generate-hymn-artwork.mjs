#!/usr/bin/env node
/**
 * Deterministic generator for Selah's Luminous Watercolor × Minimalist Nature
 * hymn covers, curated playlist covers, and default fallback artworks.
 *
 * Outputs:
 *   - 12 × 640×640  apps/app/assets/hymn-artwork/<id>.jpg                     (JPEG q=88)
 *   -  8 × 930×600  apps/app/assets/playlist-covers/<slug>.jpg                (JPEG q=86)
 *   -  3 × 900×600  apps/app/assets/images/{morning,mountains,quiet-lake}.jpg (JPEG q=86)
 *   - Optional multi-size preview matrix (--matrix <path>) for visual QA
 *
 * Built-in luminance audit enforces:
 *   - mean perceived luminance ∈ [178, 236]
 *   - dark pixels (Y < 60) === 0%
 *   - blown-out pure-white pixels (Y > 252) < 35%
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const HYMN_DIR = path.join(ROOT, "apps/app/assets/hymn-artwork");
const PLAYLIST_DIR = path.join(ROOT, "apps/app/assets/playlist-covers");
const IMAGES_DIR = path.join(ROOT, "apps/app/assets/images");

// ---------------------------------------------------------------------------
// Deterministic cold-press watercolor paper grain (raw RGBA soft-light layer)
// ---------------------------------------------------------------------------
function hash2d(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, cell, seed) {
  const gx = Math.floor(x / cell);
  const gy = Math.floor(y / cell);
  const fx = x / cell - gx;
  const fy = y / cell - gy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(gx, gy, seed);
  const b = hash2d(gx + 1, gy, seed);
  const c = hash2d(gx, gy + 1, seed);
  const d = hash2d(gx + 1, gy + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/**
 * Generates a warm cold-press cotton watercolor paper texture:
 * fine tactile tooth + subtle horizontal/vertical rag fibers + soft pigment granulation.
 */
function buildPaperGrainBuffer(width, height, seed = 20261206) {
  const buf = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fine = hash2d(x, y, seed + 11) - 0.5;
      const tooth = smoothNoise(x, y, 4.5, seed + 23) - 0.5;
      const ragH = smoothNoise(x * 0.38, y * 1.35, 6.5, seed + 37) - 0.5;
      const ragV = smoothNoise(x * 1.35, y * 0.38, 8.5, seed + 47) - 0.5;
      const washCloud = smoothNoise(x, y, 44, seed + 61) - 0.5;
      const delta = fine * 18 + tooth * 28 + ragH * 14 + ragV * 10 + washCloud * 24;
      const r = Math.max(0, Math.min(255, Math.round(130 + delta)));
      const g = Math.max(0, Math.min(255, Math.round(128 + delta * 0.96)));
      const b = Math.max(0, Math.min(255, Math.round(123 + delta * 0.9)));
      const idx = (y * width + x) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      // Tactile ~4% cold-press paper presence — authentic hand-painted warmth at 220dp & clean at 36dp
      buf[idx + 3] = 40;
    }
  }
  return buf;
}

// ---------------------------------------------------------------------------
// 12 Theme Palettes — each with unique watercolor choreography & warm-cool harmony
// Edges retain rich luminous pastel pigment so 48dp/36dp cards never wash out on white,
// while an inner sunlit core gives every artwork an uplifting radiant glow.
// ---------------------------------------------------------------------------
const THEMES = {
  "morning-star": {
    nameZh: "晨星破晓",
    grad: { x1: "0%", y1: "100%", x2: "100%", y2: "0%" },
    base: ["#E6B368", "#F8DA94", "#FCEBC0"],
    shadowTint: "#A86C24",
    sunCore: { cx: "50%", cy: "44%", r: "48%", opacity: 0.42 },
    washes: [
      { cx: 0.14, cy: 0.16, rx: 0.52, ry: 0.46, rot: -22, color: "#F7D388", opacity: 0.68, blur: 66 },
      { cx: 0.86, cy: 0.82, rx: 0.54, ry: 0.48, rot: 26, color: "#DF9F52", opacity: 0.64, blur: 72 },
      { cx: 0.84, cy: 0.16, rx: 0.46, ry: 0.42, rot: 14, color: "#F6BE78", opacity: 0.54, blur: 64 },
      { cx: 0.16, cy: 0.84, rx: 0.50, ry: 0.42, rot: -16, color: "#EBB668", opacity: 0.58, blur: 68 },
      // Organic painterly pigment veil (sharper watercolor edge depth)
      { cx: 0.34, cy: 0.66, rx: 0.40, ry: 0.28, rot: -32, color: "#F3C376", opacity: 0.28, blur: 34 },
      { cx: 0.68, cy: 0.34, rx: 0.38, ry: 0.26, rot: 24, color: "#FFF3D1", opacity: 0.42, blur: 36 },
    ],
  },
  "sunrise-praise": {
    nameZh: "朝霞颂赞",
    grad: { x1: "50%", y1: "0%", x2: "50%", y2: "100%" },
    base: ["#FCE0BD", "#F6BFA2", "#DE8E74"],
    shadowTint: "#A9523B",
    sunCore: { cx: "50%", cy: "48%", r: "50%", opacity: 0.40 },
    washes: [
      { cx: 0.14, cy: 0.20, rx: 0.50, ry: 0.44, rot: -18, color: "#FCD39D", opacity: 0.66, blur: 64 },
      { cx: 0.86, cy: 0.22, rx: 0.48, ry: 0.42, rot: 18, color: "#F9BC9C", opacity: 0.62, blur: 64 },
      { cx: 0.20, cy: 0.84, rx: 0.56, ry: 0.46, rot: -14, color: "#DC876D", opacity: 0.62, blur: 74 },
      { cx: 0.82, cy: 0.84, rx: 0.54, ry: 0.46, rot: 20, color: "#E5927A", opacity: 0.58, blur: 72 },
      { cx: 0.50, cy: 0.32, rx: 0.44, ry: 0.28, rot: 0, color: "#FFE8BE", opacity: 0.48, blur: 38 },
      { cx: 0.32, cy: 0.72, rx: 0.38, ry: 0.24, rot: -20, color: "#E99B80", opacity: 0.26, blur: 32 },
    ],
  },
  "spring-sprout": {
    nameZh: "春芽新生",
    grad: { x1: "15%", y1: "0%", x2: "85%", y2: "100%" },
    base: ["#DFECC8", "#BBD79D", "#83AA6B"],
    shadowTint: "#4A6E38",
    sunCore: { cx: "52%", cy: "42%", r: "48%", opacity: 0.38 },
    washes: [
      { cx: 0.16, cy: 0.16, rx: 0.48, ry: 0.42, rot: -14, color: "#E3EEBC", opacity: 0.68, blur: 64 },
      { cx: 0.84, cy: 0.18, rx: 0.48, ry: 0.42, rot: 18, color: "#CBE0A4", opacity: 0.62, blur: 64 },
      { cx: 0.82, cy: 0.84, rx: 0.54, ry: 0.48, rot: 22, color: "#7EA665", opacity: 0.62, blur: 74 },
      { cx: 0.16, cy: 0.82, rx: 0.50, ry: 0.44, rot: -20, color: "#9CC07E", opacity: 0.58, blur: 70 },
      { cx: 0.68, cy: 0.30, rx: 0.36, ry: 0.26, rot: -28, color: "#F3F5C9", opacity: 0.44, blur: 36 },
      { cx: 0.28, cy: 0.66, rx: 0.38, ry: 0.26, rot: 22, color: "#93B776", opacity: 0.26, blur: 34 },
    ],
  },
  "still-waters": {
    nameZh: "静水安息",
    grad: { x1: "85%", y1: "0%", x2: "15%", y2: "100%" },
    base: ["#DCEFF6", "#AED8E8", "#74ACC3"],
    shadowTint: "#3E7087",
    sunCore: { cx: "50%", cy: "44%", r: "48%", opacity: 0.38 },
    washes: [
      { cx: 0.82, cy: 0.18, rx: 0.50, ry: 0.42, rot: 16, color: "#F2ECCE", opacity: 0.52, blur: 66 },
      { cx: 0.16, cy: 0.18, rx: 0.50, ry: 0.44, rot: -14, color: "#C5E4F0", opacity: 0.68, blur: 64 },
      { cx: 0.18, cy: 0.84, rx: 0.56, ry: 0.48, rot: -18, color: "#6FA7BF", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.52, ry: 0.46, rot: 20, color: "#88BED4", opacity: 0.58, blur: 72 },
      { cx: 0.66, cy: 0.62, rx: 0.42, ry: 0.26, rot: -16, color: "#9CD0E2", opacity: 0.30, blur: 34 },
      { cx: 0.36, cy: 0.32, rx: 0.38, ry: 0.24, rot: 14, color: "#F7FBFE", opacity: 0.42, blur: 36 },
    ],
  },
  "golden-wheat": {
    nameZh: "恩典麦浪",
    grad: { x1: "0%", y1: "0%", x2: "100%", y2: "100%" },
    base: ["#F9E9BE", "#EECD82", "#CFA254"],
    shadowTint: "#946A24",
    sunCore: { cx: "50%", cy: "40%", r: "48%", opacity: 0.40 },
    washes: [
      { cx: 0.16, cy: 0.18, rx: 0.48, ry: 0.42, rot: -16, color: "#F7DFA0", opacity: 0.68, blur: 64 },
      { cx: 0.84, cy: 0.20, rx: 0.48, ry: 0.42, rot: 14, color: "#F3D388", opacity: 0.64, blur: 66 },
      { cx: 0.82, cy: 0.84, rx: 0.54, ry: 0.48, rot: 24, color: "#C99B4A", opacity: 0.64, blur: 74 },
      { cx: 0.18, cy: 0.84, rx: 0.50, ry: 0.44, rot: -22, color: "#DCB263", opacity: 0.58, blur: 70 },
      { cx: 0.52, cy: 0.28, rx: 0.40, ry: 0.28, rot: -10, color: "#FFF4D0", opacity: 0.46, blur: 36 },
      { cx: 0.72, cy: 0.68, rx: 0.36, ry: 0.26, rot: 28, color: "#D6A856", opacity: 0.26, blur: 34 },
    ],
  },
  "olive-peace": {
    nameZh: "橄榄平安",
    grad: { x1: "100%", y1: "10%", x2: "0%", y2: "90%" },
    base: ["#DFEAD8", "#B7D0B0", "#7FA67D"],
    shadowTint: "#466B46",
    sunCore: { cx: "50%", cy: 46 / 100, r: "48%", opacity: 0.36 },
    washes: [
      { cx: 0.82, cy: 0.16, rx: 0.50, ry: 0.42, rot: 18, color: "#E7E3C1", opacity: 0.58, blur: 66 },
      { cx: 0.16, cy: 0.18, rx: 0.48, ry: 0.44, rot: -16, color: "#C7DCC1", opacity: 0.66, blur: 64 },
      { cx: 0.18, cy: 0.82, rx: 0.54, ry: 0.46, rot: -20, color: "#7AA178", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.52, ry: 0.46, rot: 18, color: "#93B890", opacity: 0.58, blur: 70 },
      { cx: 0.36, cy: 0.34, rx: 0.38, ry: 0.26, rot: -22, color: "#F4F8EF", opacity: 0.42, blur: 36 },
      { cx: 0.68, cy: 0.66, rx: 0.36, ry: 0.26, rot: 20, color: "#8CB089", opacity: 0.26, blur: 34 },
    ],
  },
  "morning-light": {
    nameZh: "圣光引领",
    grad: { x1: "50%", y1: "0%", x2: "50%", y2: "100%" },
    base: ["#DCECF7", "#C2DDF0", "#8CB8D6"],
    shadowTint: "#4F7996",
    sunCore: { cx: "50%", cy: "46%", r: "52%", opacity: 0.46 },
    washes: [
      { cx: 0.50, cy: 0.36, rx: 0.54, ry: 0.46, rot: 0, color: "#FCE0A2", opacity: 0.72, blur: 68 },
      { cx: 0.14, cy: 0.16, rx: 0.46, ry: 0.40, rot: -14, color: "#C5E1F2", opacity: 0.66, blur: 62 },
      { cx: 0.86, cy: 0.16, rx: 0.46, ry: 0.40, rot: 14, color: "#FCE3B2", opacity: 0.58, blur: 62 },
      { cx: 0.16, cy: 0.84, rx: 0.54, ry: 0.46, rot: -16, color: "#85B3D1", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.84, rx: 0.54, ry: 0.46, rot: 16, color: "#94C0DC", opacity: 0.60, blur: 74 },
      { cx: 0.50, cy: 0.50, rx: 0.36, ry: 0.32, rot: 0, color: "#FFF6DB", opacity: 0.44, blur: 38 },
    ],
  },
  "mountain-hope": {
    nameZh: "仰望晴山",
    grad: { x1: "20%", y1: "0%", x2: "80%", y2: "100%" },
    base: ["#DBE9F6", "#B7D3EB", "#82AACC"],
    shadowTint: "#486E91",
    sunCore: { cx: "50%", cy: "38%", r: "46%", opacity: 0.40 },
    washes: [
      { cx: 0.54, cy: 0.24, rx: 0.54, ry: 0.42, rot: 8, color: "#FAD0A0", opacity: 0.68, blur: 68 },
      { cx: 0.16, cy: 0.18, rx: 0.48, ry: 0.40, rot: -14, color: "#C8DEF2", opacity: 0.66, blur: 64 },
      { cx: 0.18, cy: 0.84, rx: 0.56, ry: 0.46, rot: -16, color: "#7DA5C8", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.52, ry: 0.46, rot: 18, color: "#8DB3D5", opacity: 0.60, blur: 72 },
      { cx: 0.50, cy: 0.34, rx: 0.38, ry: 0.24, rot: 0, color: "#FFE8C8", opacity: 0.44, blur: 36 },
      { cx: 0.32, cy: 0.72, rx: 0.40, ry: 0.24, rot: -14, color: "#85ACD0", opacity: 0.26, blur: 32 },
    ],
  },
  "meadow-breeze": {
    nameZh: "青草溪畔",
    grad: { x1: "90%", y1: "0%", x2: "10%", y2: "100%" },
    base: ["#EDF2C8", "#C8DF9E", "#90B76F"],
    shadowTint: "#56783C",
    sunCore: { cx: "54%", cy: "42%", r: "48%", opacity: 0.38 },
    washes: [
      { cx: 0.78, cy: 0.18, rx: 0.52, ry: 0.44, rot: 16, color: "#FADFA0", opacity: 0.72, blur: 64 },
      { cx: 0.16, cy: 0.18, rx: 0.48, ry: 0.42, rot: -14, color: "#D6E8AF", opacity: 0.66, blur: 64 },
      { cx: 0.18, cy: 0.84, rx: 0.56, ry: 0.48, rot: -18, color: "#88B067", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.50, ry: 0.44, rot: 22, color: "#A9CA84", opacity: 0.58, blur: 70 },
      { cx: 0.66, cy: 0.32, rx: 0.38, ry: 0.26, rot: 20, color: "#FFF3CA", opacity: 0.46, blur: 36 },
      { cx: 0.32, cy: 0.68, rx: 0.38, ry: 0.26, rot: -24, color: "#98BC75", opacity: 0.26, blur: 34 },
    ],
  },
  "warm-grace": {
    nameZh: "暖霞救恩",
    grad: { x1: "15%", y1: "0%", x2: "85%", y2: "100%" },
    base: ["#FBE3CE", "#F1B7A9", "#D88B7E"],
    shadowTint: "#A25348",
    sunCore: { cx: "50%", cy: "46%", r: "48%", opacity: 0.42 },
    washes: [
      { cx: 0.20, cy: 0.18, rx: 0.52, ry: 0.44, rot: -16, color: "#FBD9A4", opacity: 0.70, blur: 66 },
      { cx: 0.84, cy: 0.20, rx: 0.48, ry: 0.42, rot: 16, color: "#F5C2B2", opacity: 0.62, blur: 64 },
      { cx: 0.82, cy: 0.84, rx: 0.54, ry: 0.48, rot: 22, color: "#D48477", opacity: 0.64, blur: 74 },
      { cx: 0.16, cy: 0.82, rx: 0.50, ry: 0.44, rot: -20, color: "#E39B8D", opacity: 0.58, blur: 70 },
      { cx: 0.38, cy: 0.32, rx: 0.38, ry: 0.26, rot: -18, color: "#FFEBC8", opacity: 0.46, blur: 36 },
      { cx: 0.66, cy: 0.68, rx: 0.36, ry: 0.26, rot: 24, color: "#DC8F82", opacity: 0.26, blur: 34 },
    ],
  },
  "clear-path": {
    nameZh: "光明同行",
    grad: { x1: "80%", y1: "0%", x2: "20%", y2: "100%" },
    base: ["#F7E8C6", "#E5CA94", "#AEC49A"],
    shadowTint: "#6D7E55",
    sunCore: { cx: "50%", cy: "40%", r: "48%", opacity: 0.40 },
    washes: [
      { cx: 0.50, cy: 0.16, rx: 0.52, ry: 0.40, rot: 0, color: "#FBE5AE", opacity: 0.68, blur: 64 },
      { cx: 0.84, cy: 0.22, rx: 0.48, ry: 0.42, rot: 16, color: "#F1D497", opacity: 0.62, blur: 64 },
      { cx: 0.16, cy: 0.84, rx: 0.54, ry: 0.48, rot: -16, color: "#9EB98C", opacity: 0.64, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.52, ry: 0.46, rot: 18, color: "#CEB27B", opacity: 0.60, blur: 72 },
      { cx: 0.34, cy: 0.68, rx: 0.40, ry: 0.26, rot: -22, color: "#B2C89F", opacity: 0.28, blur: 34 },
      { cx: 0.64, cy: 0.32, rx: 0.38, ry: 0.24, rot: 18, color: "#FFF4D4", opacity: 0.44, blur: 36 },
    ],
  },
  "gentle-bloom": {
    nameZh: "向阳花开",
    grad: { x1: "85%", y1: "5%", x2: "15%", y2: "95%" },
    base: ["#FBE6D8", "#F2C0BC", "#DB9895"],
    shadowTint: "#A66160",
    sunCore: { cx: "50%", cy: "46%", r: "48%", opacity: 0.40 },
    washes: [
      { cx: 0.80, cy: 0.18, rx: 0.52, ry: 0.44, rot: 16, color: "#FBDAA4", opacity: 0.70, blur: 66 },
      { cx: 0.18, cy: 0.18, rx: 0.48, ry: 0.42, rot: -14, color: "#F8D1CD", opacity: 0.66, blur: 64 },
      { cx: 0.18, cy: 0.84, rx: 0.54, ry: 0.48, rot: -18, color: "#D6908D", opacity: 0.62, blur: 74 },
      { cx: 0.84, cy: 0.82, rx: 0.50, ry: 0.44, rot: 22, color: "#E7A9A4", opacity: 0.58, blur: 70 },
      { cx: 0.68, cy: 0.32, rx: 0.38, ry: 0.26, rot: 22, color: "#FFF0D6", opacity: 0.44, blur: 36 },
      { cx: 0.32, cy: 0.68, rx: 0.38, ry: 0.26, rot: -20, color: "#DF9C99", opacity: 0.26, blur: 34 },
    ],
  },
};

// ---------------------------------------------------------------------------
// Poetic Minimalist Nature Motifs (640×640 space, centered at 320,320)
// Clean continuous paths, zero messy inner intersections, safe radius ≤ 178px,
// 8.5–10.5px main strokes + gossamer translucent ivory fills for crisp clarity
// from 36dp spinning record up to 220dp full-screen cover.
// ---------------------------------------------------------------------------
function motifElements(id, { extraSoundWaves = false, landscape = false } = {}) {
  const S = "#FFFDF8";
  const sideSparkles = landscape
    ? `
      <circle cx="96" cy="244" r="5" fill="${S}" opacity="0.52"/>
      <circle cx="72" cy="342" r="3.5" fill="${S}" opacity="0.40"/>
      <circle cx="544" cy="236" r="4.5" fill="${S}" opacity="0.50"/>
      <circle cx="568" cy="352" r="3.5" fill="${S}" opacity="0.42"/>
    `
    : "";

  switch (id) {
    case "morning-star": {
      // Classic ethereal continuous 8-point morning star (4 long cardinal + 4 graceful diagonal points, zero crossing seams)
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const deg = i * 22.5 - 90;
        const rad = (deg * Math.PI) / 180;
        const r = i % 4 === 0 ? 176 : i % 4 === 2 ? 104 : 40;
        pts.push([320 + Math.cos(rad) * r, 320 + Math.sin(rad) * r]);
      }
      let starPath = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} `;
      for (let i = 1; i < pts.length; i++) {
        starPath += `L ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} `;
      }
      starPath += "Z";
      const outerDots = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]
        .map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 320 + Math.cos(rad) * 144;
          const cy = 320 + Math.sin(rad) * 144;
          return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="${S}" opacity="0.78"/>`;
        })
        .join("");
      return `
        ${sideSparkles}
        <circle cx="320" cy="320" r="118" fill="none" stroke="${S}" stroke-width="5.5" opacity="0.42" stroke-dasharray="16 14"/>
        <path d="${starPath}" fill="${S}" fill-opacity="0.30" stroke="${S}" stroke-width="8.5" stroke-linejoin="round" opacity="0.95"/>
        <circle cx="320" cy="320" r="17" fill="${S}" opacity="0.90"/>
        ${outerDots}
      `;
    }

    case "sunrise-praise": {
      // Radiant rising dawn sun with 7 symmetrical upward beams + soft curved cloud-ribbon arcs
      const angles = [-72, -48, -24, 0, 24, 48, 72];
      const rays = angles
        .map((deg, idx) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const r1 = 86;
          const r2 = idx % 2 === 1 ? 172 : 148;
          const x1 = 320 + Math.cos(rad) * r1;
          const y1 = 344 + Math.sin(rad) * r1;
          const x2 = 320 + Math.cos(rad) * r2;
          const y2 = 344 + Math.sin(rad) * r2;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${S}" stroke-width="9.5" stroke-linecap="round" opacity="0.92"/>`;
        })
        .join("");
      return `
        ${sideSparkles}
        <circle cx="320" cy="344" r="60" fill="${S}" fill-opacity="0.28" stroke="${S}" stroke-width="9.5" opacity="0.94"/>
        ${rays}
        <path d="M 186 388 Q 320 358 454 388" fill="none" stroke="${S}" stroke-width="9" stroke-linecap="round" opacity="0.90"/>
        <path d="M 230 426 Q 320 406 410 426" fill="none" stroke="${S}" stroke-width="7.5" stroke-linecap="round" opacity="0.68"/>
      `;
    }

    case "spring-sprout": {
      // Poetic Selah botanical twin-leaf sprout unfurling gracefully from curving stem (clean, airy, no stiff ring)
      return `
        ${sideSparkles}
        <path d="M 318 468 C 316 402 320 344 322 282" fill="none" stroke="${S}" stroke-width="10" stroke-linecap="round" opacity="0.94"/>
        <path d="M 319 362 C 248 358 186 310 176 226 C 258 226 312 282 319 362 Z"
          fill="${S}" fill-opacity="0.26" stroke="${S}" stroke-width="9.5" stroke-linejoin="round" opacity="0.94"/>
        <path d="M 321 334 C 392 326 454 274 462 192 C 380 194 326 252 321 334 Z"
          fill="${S}" fill-opacity="0.30" stroke="${S}" stroke-width="9.5" stroke-linejoin="round" opacity="0.94"/>
        <path d="M 316 356 C 280 326 244 294 216 258" fill="none" stroke="${S}" stroke-width="6" stroke-linecap="round" opacity="0.72"/>
        <path d="M 324 328 C 362 296 398 262 426 224" fill="none" stroke="${S}" stroke-width="6" stroke-linecap="round" opacity="0.72"/>
        <circle cx="320" cy="182" r="8" fill="${S}" opacity="0.88"/>
        <circle cx="268" cy="196" r="4.5" fill="${S}" opacity="0.64"/>
        <circle cx="378" cy="176" r="4.5" fill="${S}" opacity="0.64"/>
      `;
    }

    case "still-waters": {
      // Concentric translucent water ripples + luminous dewdrop center (rotation-harmonious)
      return `
        ${sideSparkles}
        <circle cx="320" cy="320" r="34" fill="${S}" fill-opacity="0.32" stroke="${S}" stroke-width="9" opacity="0.94"/>
        <path d="M 244 294 A 80 80 0 1 1 294 396" fill="none" stroke="${S}" stroke-width="9" stroke-linecap="round" opacity="0.90"/>
        <path d="M 250 356 A 80 80 0 0 1 244 318" fill="none" stroke="${S}" stroke-width="8" stroke-linecap="round" opacity="0.70"/>
        <path d="M 196 286 A 130 130 0 0 1 436 260" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.84"/>
        <path d="M 444 356 A 130 130 0 0 1 212 394" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.84"/>
        <path d="M 218 188 A 170 170 0 0 1 438 202" fill="none" stroke="${S}" stroke-width="6.5" stroke-linecap="round" opacity="0.58"/>
        <path d="M 426 448 A 170 170 0 0 1 206 436" fill="none" stroke="${S}" stroke-width="6.5" stroke-linecap="round" opacity="0.58"/>
        <circle cx="320" cy="188" r="6.5" fill="${S}" opacity="0.84"/>
        <circle cx="320" cy="452" r="5.5" fill="${S}" opacity="0.70"/>
      `;
    }

    case "golden-wheat": {
      // Classic 3-stalk golden wheat sheaf fanning upward gracefully (abundant, botanical, distinct from olive-peace wreath)
      const drawWheatEar = (flip) => {
        const sx = flip ? -1 : 1;
        const px = (x) => 320 + sx * x;
        const grains = [
          { x: 40, y: 344, rot: 20 },
          { x: 74, y: 320, rot: 52 },
          { x: 60, y: 294, rot: 16 },
          { x: 96, y: 274, rot: 54 },
          { x: 80, y: 246, rot: 18 },
          { x: 116, y: 230, rot: 56 },
          { x: 106, y: 196, rot: 34 },
        ];
        const kernels = grains
          .map(({ x, y, rot }) => {
            const cx = px(x);
            const r = flip ? -rot : rot;
            return `
              <g transform="translate(${cx.toFixed(1)}, ${y}) rotate(${r})">
                <path d="M 0 -21 C 12 -9 12 9 0 21 C -12 9 -12 -9 0 -21 Z"
                  fill="${S}" fill-opacity="0.30" stroke="${S}" stroke-width="7.5" stroke-linejoin="round" opacity="0.93"/>
              </g>
            `;
          })
          .join("");
        return `
          <path d="M ${px(-30)} 462 C ${px(0)} 390 ${px(52)} 300 ${px(116)} 192"
            fill="none" stroke="${S}" stroke-width="9" stroke-linecap="round" opacity="0.93"/>
          ${kernels}
        `;
      };
      return `
        ${sideSparkles}
        ${drawWheatEar(false)}
        ${drawWheatEar(true)}
        <!-- Center tall golden ear -->
        <path d="M 320 456 L 320 226" fill="none" stroke="${S}" stroke-width="8" stroke-linecap="round" opacity="0.80"/>
        <path d="M 320 156 C 334 176 334 202 320 222 C 306 202 306 176 320 156 Z"
          fill="${S}" fill-opacity="0.34" stroke="${S}" stroke-width="8" stroke-linejoin="round" opacity="0.95"/>
        <g transform="translate(298, 250) rotate(-32)">
          <path d="M 0 -20 C 11 -8 11 8 0 20 C -11 8 -11 -8 0 -20 Z"
            fill="${S}" fill-opacity="0.28" stroke="${S}" stroke-width="7.5" stroke-linejoin="round" opacity="0.90"/>
        </g>
        <g transform="translate(342, 250) rotate(32)">
          <path d="M 0 -20 C 11 -8 11 8 0 20 C -11 8 -11 -8 0 -20 Z"
            fill="${S}" fill-opacity="0.28" stroke="${S}" stroke-width="7.5" stroke-linejoin="round" opacity="0.90"/>
        </g>
        <!-- Soft harvest ribbon tie -->
        <path d="M 288 408 Q 320 422 352 408" fill="none" stroke="${S}" stroke-width="8" stroke-linecap="round" opacity="0.86"/>
      `;
    }

    case "olive-peace": {
      // Graceful open circular olive wreath (exquisite in circular spinning record)
      const drawBranch = (flip) => {
        const sx = flip ? -1 : 1;
        const px = (x) => 320 + sx * x;
        const leaves = [
          { x: -94, y: 396, rot: -55 },
          { x: -126, y: 336, rot: -20 },
          { x: -122, y: 272, rot: 14 },
          { x: -86, y: 216, rot: 46 },
          { x: -34, y: 184, rot: 74 },
        ];
        const items = leaves
          .map(({ x, y, rot }) => {
            const cx = px(x);
            const r = flip ? -rot : rot;
            return `
              <g transform="translate(${cx.toFixed(1)}, ${y}) rotate(${r})">
                <path d="M 0 -27 C 14 -12 14 12 0 27 C -14 12 -14 -12 0 -27 Z"
                  fill="${S}" fill-opacity="0.28" stroke="${S}" stroke-width="7.8" stroke-linejoin="round" opacity="0.94"/>
              </g>
            `;
          })
          .join("");
        return `
          <path d="M ${px(-26)} 452 C ${px(-134)} 416 ${px(-164)} 264 ${px(-52)} 186"
            fill="none" stroke="${S}" stroke-width="9" stroke-linecap="round" opacity="0.92"/>
          ${items}
        `;
      };
      return `
        ${sideSparkles}
        ${drawBranch(false)}
        ${drawBranch(true)}
        <circle cx="320" cy="456" r="7.5" fill="${S}" opacity="0.88"/>
        <circle cx="320" cy="174" r="6.5" fill="${S}" opacity="0.82"/>
      `;
    }

    case "morning-light": {
      // Radiant 6-beam morning light with soft luminous center ring (+ optional soundwave arcs for special-recordings)
      const beams = [0, 60, 120, 180, 240, 300]
        .map((deg) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const x1 = 320 + Math.cos(rad) * 62;
          const y1 = 320 + Math.sin(rad) * 62;
          const x2 = 320 + Math.cos(rad) * 168;
          const y2 = 320 + Math.sin(rad) * 168;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${S}" stroke-width="9.5" stroke-linecap="round" opacity="0.94"/>`;
        })
        .join("");
      const halfBeams = [30, 90, 150, 210, 270, 330]
        .map((deg) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const x1 = 320 + Math.cos(rad) * 76;
          const y1 = 320 + Math.sin(rad) * 76;
          const x2 = 320 + Math.cos(rad) * 126;
          const y2 = 320 + Math.sin(rad) * 126;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${S}" stroke-width="7.5" stroke-linecap="round" opacity="0.72"/>`;
        })
        .join("");
      const soundWaves = extraSoundWaves
        ? `
          <path d="M 142 246 A 192 192 0 0 0 142 394" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.78"/>
          <path d="M 104 212 A 236 236 0 0 0 104 428" fill="none" stroke="${S}" stroke-width="7" stroke-linecap="round" opacity="0.56"/>
          <path d="M 498 246 A 192 192 0 0 1 498 394" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.78"/>
          <path d="M 536 212 A 236 236 0 0 1 536 428" fill="none" stroke="${S}" stroke-width="7" stroke-linecap="round" opacity="0.56"/>
        `
        : `<circle cx="320" cy="320" r="144" fill="none" stroke="${S}" stroke-width="5.5" opacity="0.44"/>`;
      return `
        ${sideSparkles}
        ${soundWaves}
        <circle cx="320" cy="320" r="44" fill="${S}" fill-opacity="0.36" stroke="${S}" stroke-width="9" opacity="0.96"/>
        ${beams}
        ${halfBeams}
      `;
    }

    case "mountain-hope": {
      // Soft rounded twin mountain ridges cradled inside a luminous medallion halo + dawn sun above peaks
      return `
        ${sideSparkles}
        <circle cx="320" cy="320" r="162" fill="${S}" fill-opacity="0.11" stroke="${S}" stroke-width="7.5" opacity="0.68"/>
        <circle cx="320" cy="234" r="30" fill="${S}" fill-opacity="0.40" stroke="${S}" stroke-width="8.5" opacity="0.94"/>
        <path d="M 182 378 C 228 308 264 280 296 314 C 318 336 336 336 356 312 C 384 276 416 306 458 378"
          fill="${S}" fill-opacity="0.20" stroke="${S}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.94"/>
        <path d="M 216 418 C 270 364 318 352 366 374 C 392 386 410 398 426 416"
          fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.82"/>
        <circle cx="246" cy="220" r="5.5" fill="${S}" opacity="0.72"/>
        <circle cx="394" cy="220" r="5.5" fill="${S}" opacity="0.72"/>
      `;
    }

    case "meadow-breeze": {
      // Harmoniously centered sunlit breeze: 3 sweeping rhythmic meadow blades + buoyant wind curls + warm sun-orb
      return `
        ${sideSparkles}
        <circle cx="378" cy="224" r="34" fill="${S}" fill-opacity="0.36" stroke="${S}" stroke-width="8.5" opacity="0.94"/>
        <path d="M 218 456 C 218 364 256 286 322 216" fill="none" stroke="${S}" stroke-width="9.5" stroke-linecap="round" opacity="0.94"/>
        <path d="M 276 462 C 296 382 348 318 434 278" fill="none" stroke="${S}" stroke-width="9.5" stroke-linecap="round" opacity="0.92"/>
        <path d="M 184 388 C 214 338 254 312 302 298" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.80"/>
        <path d="M 338 408 C 378 374 416 356 454 352" fill="none" stroke="${S}" stroke-width="8.5" stroke-linecap="round" opacity="0.80"/>
        <path d="M 186 274 C 228 242 268 238 304 252" fill="none" stroke="${S}" stroke-width="6.5" stroke-linecap="round" opacity="0.64"/>
        <circle cx="438" cy="198" r="6" fill="${S}" opacity="0.82"/>
        <circle cx="222" cy="220" r="5.5" fill="${S}" opacity="0.72"/>
      `;
    }

    case "warm-grace": {
      // Ethereal slender Latin cross of pure light with soft glowing heart halo & 4 gentle diagonal sparkles (zero crosshair read, zero dark wood!)
      const glimmers = [45, 135, 225, 315]
        .map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x1 = 320 + Math.cos(rad) * 96;
          const y1 = 294 + Math.sin(rad) * 96;
          const x2 = 320 + Math.cos(rad) * 124;
          const y2 = 294 + Math.sin(rad) * 124;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${S}" stroke-width="6.5" stroke-linecap="round" opacity="0.72"/>`;
        })
        .join("");
      return `
        ${sideSparkles}
        <!-- Soft luminous grace halo cradling the heart of the cross -->
        <circle cx="320" cy="294" r="78" fill="${S}" fill-opacity="0.18" stroke="${S}" stroke-width="7" opacity="0.68"/>
        <circle cx="320" cy="294" r="118" fill="none" stroke="${S}" stroke-width="5" opacity="0.34" stroke-dasharray="14 14"/>
        ${glimmers}
        <!-- Slender luminous cross of grace (warm Latin proportion, radiant glowing center) -->
        <line x1="320" y1="162" x2="320" y2="478" stroke="${S}" stroke-width="11" stroke-linecap="round" opacity="0.96"/>
        <line x1="212" y1="294" x2="428" y2="294" stroke="${S}" stroke-width="11" stroke-linecap="round" opacity="0.96"/>
        <circle cx="320" cy="294" r="24" fill="${S}" fill-opacity="0.46" opacity="0.95"/>
        <circle cx="320" cy="294" r="10" fill="${S}" opacity="0.96"/>
        <circle cx="220" cy="194" r="4.8" fill="${S}" opacity="0.72"/>
        <circle cx="420" cy="194" r="4.8" fill="${S}" opacity="0.72"/>
        <circle cx="220" cy="394" r="4.8" fill="${S}" opacity="0.72"/>
        <circle cx="420" cy="394" r="4.8" fill="${S}" opacity="0.72"/>
      `;
    }

    case "clear-path": {
      // Graceful S-curved sunlit pathway winding through gentle open meadows toward a bright morning sun
      const sunRays = [-60, -25, 10, 45, 80]
        .map((deg) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const x1 = 368 + Math.cos(rad) * 42;
          const y1 = 212 + Math.sin(rad) * 42;
          const x2 = 368 + Math.cos(rad) * 68;
          const y2 = 212 + Math.sin(rad) * 68;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${S}" stroke-width="7" stroke-linecap="round" opacity="0.80"/>`;
        })
        .join("");
      return `
        ${sideSparkles}
        <!-- Glowing morning sun ahead -->
        <circle cx="368" cy="212" r="28" fill="${S}" fill-opacity="0.42" stroke="${S}" stroke-width="8.5" opacity="0.95"/>
        ${sunRays}
        <!-- Gentle sunlit hillside contours (cleanly parted around the road, no overlap) -->
        <path d="M 168 352 Q 240 318 304 340" fill="none" stroke="${S}" stroke-width="7.5" stroke-linecap="round" opacity="0.64"/>
        <path d="M 396 326 Q 436 318 474 342" fill="none" stroke="${S}" stroke-width="7.5" stroke-linecap="round" opacity="0.64"/>
        <!-- Graceful S-winding luminous road ascending cleanly toward the dawn light -->
        <path d="M 206 462 C 218 400 332 378 336 330 C 338 302 316 286 334 262"
          fill="none" stroke="${S}" stroke-width="10" stroke-linecap="round" opacity="0.95"/>
        <path d="M 366 464 C 344 406 392 372 376 322 C 368 296 350 282 352 264"
          fill="none" stroke="${S}" stroke-width="9.5" stroke-linecap="round" opacity="0.86"/>
        <!-- Soft stepping-light shimmer dots along the path -->
        <circle cx="290" cy="436" r="5.5" fill="${S}" opacity="0.78"/>
        <circle cx="322" cy="392" r="5" fill="${S}" opacity="0.72"/>
        <circle cx="352" cy="346" r="4.5" fill="${S}" opacity="0.68"/>
      `;
    }

    case "gentle-bloom": {
      // 6-petal radiant open blossom (symmetrical, luminous, gorgeous spinning on record)
      const petals = [0, 60, 120, 180, 240, 300]
        .map(
          (deg) => `
          <g transform="translate(320, 320) rotate(${deg})">
            <path d="M 0 -30 C 40 -52 56 -116 0 -160 C -56 -116 -40 -52 0 -30 Z"
              fill="${S}" fill-opacity="0.28" stroke="${S}" stroke-width="8.5" stroke-linejoin="round" opacity="0.94"/>
          </g>
        `,
        )
        .join("");
      const stamens = [30, 90, 150, 210, 270, 330]
        .map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 320 + Math.cos(rad) * 58;
          const cy = 320 + Math.sin(rad) * 58;
          return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="${S}" opacity="0.82"/>`;
        })
        .join("");
      return `
        ${sideSparkles}
        ${petals}
        <circle cx="320" cy="320" r="30" fill="${S}" fill-opacity="0.44" stroke="${S}" stroke-width="8" opacity="0.96"/>
        ${stamens}
      `;
    }

    default:
      throw new Error(`Unknown motif: ${id}`);
  }
}

// ---------------------------------------------------------------------------
// Compose complete SVG for any aspect ratio (1:1, 1.55:1, 1.5:1)
// ---------------------------------------------------------------------------
function buildSvg(themeId, width, height, options = {}) {
  const theme = THEMES[themeId];
  if (!theme) throw new Error(`Unknown theme: ${themeId}`);
  const landscape = width > height;
  const minDim = Math.min(width, height);
  const scale = (minDim / 640) * (options.motifScale ?? 1);
  const offsetX = width / 2 - 320 * scale;
  const offsetY = height / 2 - 320 * scale;

  const blurDefs = theme.washes
    .map(
      (w, idx) => `
      <filter id="wb-${idx}" filterUnits="userSpaceOnUse" x="-260" y="-260" width="${width + 520}" height="${height + 520}">
        <feGaussianBlur stdDeviation="${Math.round(w.blur * (minDim / 640))}" />
      </filter>`,
    )
    .join("");

  const washShapes = theme.washes
    .map((w, idx) => {
      const cx = (w.cx * width).toFixed(1);
      const cy = (w.cy * height).toFixed(1);
      const rx = (w.rx * width).toFixed(1);
      const ry = (w.ry * height).toFixed(1);
      return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${w.rot} ${cx} ${cy})" fill="${w.color}" opacity="${w.opacity}" filter="url(#wb-${idx})"/>`;
    })
    .join("\n      ");

  const motif = motifElements(themeId, { ...options, landscape });
  const sc = theme.sunCore;
  const scCy = typeof sc.cy === "number" ? `${Math.round(sc.cy * 100)}%` : sc.cy;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg-base" x1="${theme.grad.x1}" y1="${theme.grad.y1}" x2="${theme.grad.x2}" y2="${theme.grad.y2}">
      <stop offset="0%" stop-color="${theme.base[0]}"/>
      <stop offset="52%" stop-color="${theme.base[1]}"/>
      <stop offset="100%" stop-color="${theme.base[2]}"/>
    </linearGradient>
    <radialGradient id="top-sun" cx="${sc.cx}" cy="${scCy}" r="${sc.r}">
      <stop offset="0%" stop-color="#FFFDF8" stop-opacity="${sc.opacity}"/>
      <stop offset="55%" stop-color="#FFFDF8" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#FFFDF8" stop-opacity="0"/>
    </radialGradient>
    <filter id="motif-shadow" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">
      <feGaussianBlur stdDeviation="${(4.5 * scale).toFixed(2)}"/>
    </filter>
    ${blurDefs}
  </defs>

  <!-- Layer 1: Warm luminous base gradient -->
  <rect width="${width}" height="${height}" fill="url(#bg-base)"/>

  <!-- Layer 2: Multi-layer soft watercolor blooms + luminous sunlit core -->
  <g>
      ${washShapes}
      <rect width="${width}" height="${height}" fill="url(#top-sun)"/>
  </g>

  <!-- Layer 4a: Subtle tonal soft shadow behind fine-line nature motif -->
  <g transform="translate(${offsetX.toFixed(2)}, ${(offsetY + 3.5 * scale).toFixed(2)}) scale(${scale.toFixed(4)})"
     opacity="0.18" filter="url(#motif-shadow)">
    ${motif.replaceAll("#FFFDF8", theme.shadowTint)}
  </g>

  <!-- Layer 4b: Crisp luminous warm-ivory botanical/celestial motif -->
  <g transform="translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${scale.toFixed(4)})">
    ${motif}
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// Render SVG + Layer 3 Watercolor Paper Grain + JPEG output + Luminance audit
// ---------------------------------------------------------------------------
const grainCache = new Map();
function getPaperGrain(width, height) {
  const key = `${width}x${height}`;
  if (!grainCache.has(key)) {
    grainCache.set(key, {
      input: buildPaperGrainBuffer(width, height, 20261206),
      raw: { width, height, channels: 4 },
      blend: "soft-light",
    });
  }
  return grainCache.get(key);
}

async function renderArtwork({ themeId, width, height, quality, outPath, options = {} }) {
  const svg = buildSvg(themeId, width, height, options);
  const grain = getPaperGrain(width, height);

  const pipeline = sharp(Buffer.from(svg), { density: 72 })
    .resize(width, height, { fit: "fill" })
    .composite([grain])
    .flatten({ background: "#FFFDF8" });

  await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
  await pipeline.clone().jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" }).toFile(outPath);

  // Automatic perceived luminance audit on the actual saved JPEG
  const { data, info } = await sharp(outPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = info.width * info.height;
  let sumY = 0;
  let darkCount = 0;
  let blownWhiteCount = 0;
  for (let i = 0; i < data.length; i += 3) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sumY += y;
    if (y < 60) darkCount++;
    if (y > 252) blownWhiteCount++;
  }
  const meanY = sumY / pixels;
  const darkPct = (darkCount / pixels) * 100;
  const whitePct = (blownWhiteCount / pixels) * 100;
  const rel = path.relative(ROOT, outPath);

  const problems = [];
  if (meanY < 178 || meanY > 236) problems.push(`meanY=${meanY.toFixed(1)} out of [178, 236]`);
  if (darkPct > 0) problems.push(`darkPct=${darkPct.toFixed(3)}% > 0%`);
  if (whitePct >= 35) problems.push(`whitePct=${whitePct.toFixed(1)}% >= 35%`);

  return { rel, themeId, width, height, meanY, darkPct, whitePct, problems };
}

// ---------------------------------------------------------------------------
// Asset Manifests
// ---------------------------------------------------------------------------
const HYMN_IDS = Object.keys(THEMES);

const PLAYLIST_SPECS = [
  { slug: "praise-and-worship", themeId: "sunrise-praise", label: "赞美敬拜" },
  { slug: "quiet-prayer", themeId: "still-waters", label: "安静祷告" },
  { slug: "peace-and-hope", themeId: "morning-star", label: "平安与盼望" },
  { slug: "grace-and-gratitude", themeId: "golden-wheat", label: "恩典与感恩" },
  { slug: "cross-and-salvation", themeId: "warm-grace", label: "十架与救恩" },
  { slug: "surrender-and-discipleship", themeId: "clear-path", label: "献上与跟随" },
  { slug: "blessings-and-fellowship", themeId: "gentle-bloom", label: "祝福与同行" },
  { slug: "special-recordings", themeId: "morning-light", label: "特别录音", options: { extraSoundWaves: true, motifScale: 0.96 } },
];

const FALLBACK_SPECS = [
  { file: "morning.jpg", themeId: "morning-star" },
  { file: "mountains.jpg", themeId: "mountain-hope" },
  { file: "quiet-lake.jpg", themeId: "still-waters" },
];

// ---------------------------------------------------------------------------
// Multi-size Preview Matrix Generator (12 hymns + 48dp square + 36dp rotated
// record + 8 playlist covers + 3 fallback images)
// ---------------------------------------------------------------------------
async function buildPreviewMatrix(matrixPath) {
  const bg = "#F6F5F0";
  const W = 1680;
  const cols = 4;
  const cellW = 390;
  const cellH = 266;
  const padX = 60;
  const headerH = 84;

  const sec1Y = headerH;
  const sec1H = 3 * cellH + 24;

  const sec2TitleY = sec1Y + sec1H + 24;
  const sec2Y = sec2TitleY + 46;
  const plW = 360;
  const plH = 232;
  const plCellH = 276;
  const sec2H = 2 * plCellH + 16;

  const sec3TitleY = sec2Y + sec2H + 24;
  const sec3Y = sec3TitleY + 46;
  const fbW = 360;
  const fbH = 240;
  const totalH = sec3Y + fbH + 74;

  const composites = [];
  const labelSvgParts = [];
  const escapeXml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  labelSvgParts.push(
    `<text x="${padX}" y="52" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="28" font-weight="600" fill="#263024">Selah Luminous Hymn Artwork Matrix — 12 Themes (Large + 48dp + 36dp Rotated Record)</text>`,
  );

  const roundedMask = (size, radius) =>
    Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`);
  const circleMask = (size) =>
    Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);

  for (let i = 0; i < HYMN_IDS.length; i++) {
    const id = HYMN_IDS[i];
    const theme = THEMES[id];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * cellW;
    const y = sec1Y + row * cellH;
    const src = path.join(HYMN_DIR, `${id}.jpg`);

    const bigSize = 186;
    const bigRounded = await sharp(src)
      .resize(bigSize, bigSize)
      .composite([{ input: roundedMask(bigSize, 16), blend: "dest-in" }])
      .png()
      .toBuffer();
    composites.push({ input: bigRounded, left: x, top: y });
    labelSvgParts.push(
      `<rect x="${x}" y="${y}" width="${bigSize}" height="${bigSize}" rx="16" ry="16" fill="none" stroke="#DDDAD0" stroke-width="1.5"/>`,
    );

    const sqX = x + bigSize + 20;
    const sqY = y + 10;
    const sqSize = 72;
    const sqRounded = await sharp(src)
      .resize(sqSize, sqSize)
      .composite([{ input: roundedMask(sqSize, 12), blend: "dest-in" }])
      .png()
      .toBuffer();
    labelSvgParts.push(
      `<rect x="${sqX - 10}" y="${sqY - 10}" width="${sqSize + 64}" height="${sqSize + 20}" rx="14" fill="#FFFFFF" stroke="#E4E1D8" stroke-width="1"/>`,
    );
    composites.push({ input: sqRounded, left: sqX, top: sqY });
    labelSvgParts.push(
      `<rect x="${sqX}" y="${sqY}" width="${sqSize}" height="${sqSize}" rx="12" fill="none" stroke="#DDDAD0" stroke-width="1.2"/>`,
      `<text x="${sqX + sqSize + 8}" y="${sqY + 32}" font-family="Helvetica Neue, Arial, sans-serif" font-size="13" fill="#6F776B">48dp</text>`,
      `<text x="${sqX + sqSize + 8}" y="${sqY + 50}" font-family="Helvetica Neue, Arial, sans-serif" font-size="12" fill="#90988C">card</text>`,
    );

    const recOuter = 72;
    const recInner = 64;
    const recX = sqX;
    const recY = y + 108;
    const rotBuf = await sharp(src)
      .resize(recInner, recInner)
      .rotate(35, { background: { r: 255, g: 253, b: 248, alpha: 1 } })
      .png()
      .toBuffer();
    const rotMeta = await sharp(rotBuf).metadata();
    const rw = rotMeta.width ?? recInner;
    const rh = rotMeta.height ?? recInner;
    const rotImg = await sharp(rotBuf)
      .extract({
        left: Math.max(0, Math.floor((rw - recInner) / 2)),
        top: Math.max(0, Math.floor((rh - recInner) / 2)),
        width: recInner,
        height: recInner,
      })
      .composite([{ input: circleMask(recInner), blend: "dest-in" }])
      .png()
      .toBuffer();

    labelSvgParts.push(
      `<rect x="${recX - 10}" y="${recY - 10}" width="${recOuter + 64}" height="${recOuter + 20}" rx="14" fill="#FFFFFF" stroke="#E4E1D8" stroke-width="1"/>`,
      `<circle cx="${recX + recOuter / 2}" cy="${recY + recOuter / 2}" r="${recOuter / 2}" fill="#FFFFFF" stroke="#D9D6CC" stroke-width="1.5"/>`,
    );
    composites.push({ input: rotImg, left: recX + 4, top: recY + 4 });
    labelSvgParts.push(
      `<text x="${recX + recOuter + 8}" y="${recY + 32}" font-family="Helvetica Neue, Arial, sans-serif" font-size="13" fill="#6F776B">36dp</text>`,
      `<text x="${recX + recOuter + 8}" y="${recY + 50}" font-family="Helvetica Neue, Arial, sans-serif" font-size="12" fill="#90988C">35° spin</text>`,
    );

    labelSvgParts.push(
      `<text x="${x}" y="${y + bigSize + 24}" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="16" font-weight="600" fill="#263024">${escapeXml(theme.nameZh)}  <tspan font-weight="400" fill="#6B7468" font-size="14">${escapeXml(id)}</tspan></text>`,
    );
  }

  labelSvgParts.push(
    `<text x="${padX}" y="${sec2TitleY + 26}" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="24" font-weight="600" fill="#263024">8 Curated Playlist Covers (1.55:1 · 930×600)</text>`,
  );
  const plMask = Buffer.from(`<svg width="${plW}" height="${plH}"><rect width="${plW}" height="${plH}" rx="14" ry="14" fill="#fff"/></svg>`);
  for (let i = 0; i < PLAYLIST_SPECS.length; i++) {
    const spec = PLAYLIST_SPECS[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * cellW;
    const y = sec2Y + row * plCellH;
    const src = path.join(PLAYLIST_DIR, `${spec.slug}.jpg`);
    const img = await sharp(src)
      .resize(plW, plH)
      .composite([{ input: plMask, blend: "dest-in" }])
      .png()
      .toBuffer();
    composites.push({ input: img, left: x, top: y });
    labelSvgParts.push(
      `<rect x="${x}" y="${y}" width="${plW}" height="${plH}" rx="14" fill="none" stroke="#DDDAD0" stroke-width="1.5"/>`,
      `<text x="${x}" y="${y + plH + 24}" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="15" font-weight="600" fill="#263024">${escapeXml(spec.label)}  <tspan font-weight="400" fill="#6B7468" font-size="13">${escapeXml(spec.slug)}</tspan></text>`,
    );
  }

  labelSvgParts.push(
    `<text x="${padX}" y="${sec3TitleY + 26}" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="24" font-weight="600" fill="#263024">3 Default Fallback Artworks (900×600)</text>`,
  );
  const fbMask = Buffer.from(`<svg width="${fbW}" height="${fbH}"><rect width="${fbW}" height="${fbH}" rx="14" ry="14" fill="#fff"/></svg>`);
  for (let i = 0; i < FALLBACK_SPECS.length; i++) {
    const spec = FALLBACK_SPECS[i];
    const x = padX + i * cellW;
    const y = sec3Y;
    const src = path.join(IMAGES_DIR, spec.file);
    const img = await sharp(src)
      .resize(fbW, fbH)
      .composite([{ input: fbMask, blend: "dest-in" }])
      .png()
      .toBuffer();
    composites.push({ input: img, left: x, top: y });
    labelSvgParts.push(
      `<rect x="${x}" y="${y}" width="${fbW}" height="${fbH}" rx="14" fill="none" stroke="#DDDAD0" stroke-width="1.5"/>`,
      `<text x="${x}" y="${y + fbH + 24}" font-family="Helvetica Neue, Arial, sans-serif" font-size="15" font-weight="600" fill="#263024">${escapeXml(spec.file)}  <tspan font-weight="400" fill="#6B7468" font-size="13">← ${escapeXml(spec.themeId)}</tspan></text>`,
    );
  }

  const centerHolesSvg = HYMN_IDS.map((_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * cellW;
    const y = sec1Y + row * cellH;
    const cx = x + 186 + 20 + 36;
    const cy = y + 108 + 36;
    return `<circle cx="${cx}" cy="${cy}" r="6" fill="#FFFFFF" stroke="#D5D2C8" stroke-width="1.5"/>`;
  }).join("");

  const bgOverlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}">${labelSvgParts.join("\n")}</svg>`,
  );
  const topOverlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}">${centerHolesSvg}</svg>`,
  );

  await fs.promises.mkdir(path.dirname(matrixPath), { recursive: true });
  await sharp({
    create: { width: W, height: totalH, channels: 4, background: bg },
  })
    .composite([{ input: bgOverlay, left: 0, top: 0 }, ...composites, { input: topOverlay, left: 0, top: 0 }])
    .flatten({ background: bg })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(matrixPath);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const matrixIdx = args.indexOf("--matrix");
  const matrixPath = matrixIdx >= 0 ? path.resolve(ROOT, args[matrixIdx + 1]) : null;

  const jobs = [
    ...HYMN_IDS.map((themeId) => ({
      themeId,
      width: 640,
      height: 640,
      quality: 88,
      outPath: path.join(HYMN_DIR, `${themeId}.jpg`),
    })),
    ...PLAYLIST_SPECS.map((spec) => ({
      themeId: spec.themeId,
      width: 930,
      height: 600,
      quality: 86,
      outPath: path.join(PLAYLIST_DIR, `${spec.slug}.jpg`),
      options: spec.options ?? { motifScale: 1.04 },
    })),
    ...FALLBACK_SPECS.map((spec) => ({
      themeId: spec.themeId,
      width: 900,
      height: 600,
      quality: 86,
      outPath: path.join(IMAGES_DIR, spec.file),
      options: { motifScale: 1.04 },
    })),
  ];

  const results = [];
  for (const job of jobs) {
    results.push(await renderArtwork(job));
  }

  console.log("\n=== Luminous Hymn Artwork Luminance Audit ===");
  let failed = 0;
  for (const r of results) {
    const status = r.problems.length ? `FAIL (${r.problems.join("; ")})` : "OK";
    if (r.problems.length) failed++;
    console.log(
      `${status.padEnd(6)} ${r.rel.padEnd(56)} meanY=${r.meanY.toFixed(1).padStart(5)}  dark=${r.darkPct.toFixed(2)}%  white=${r.whitePct.toFixed(1).padStart(4)}%`,
    );
  }

  if (matrixPath) {
    await buildPreviewMatrix(matrixPath);
    console.log(`\nPreview matrix written to: ${path.relative(ROOT, matrixPath)}`);
  }

  if (failed > 0) {
    console.error(`\nERROR: ${failed} artwork(s) failed luminance criteria.`);
    process.exit(1);
  }
  console.log(`\nAll ${results.length} artworks passed luminance & quality checks.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
