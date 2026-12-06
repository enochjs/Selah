#!/usr/bin/env node
/**
 * Deterministic pipeline for Selah's Sunlit Impressionist Oil & Gouache
 * hymn covers, curated playlist covers, and default fallback artworks.
 *
 * Reads full-resolution master paintings from:
 *   storage/imports/hymn-artwork/2026-12-06/<themeId>.jpg (git-ignored)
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
const MASTER_DIR = path.join(ROOT, "storage/imports/hymn-artwork/2026-12-06");
const HYMN_DIR = path.join(ROOT, "apps/app/assets/hymn-artwork");
const PLAYLIST_DIR = path.join(ROOT, "apps/app/assets/playlist-covers");
const IMAGES_DIR = path.join(ROOT, "apps/app/assets/images");

const THEMES = {
  "morning-star": { nameZh: "晨星破晓", focusY: 0.48 },
  "sunrise-praise": { nameZh: "朝霞颂赞", focusY: 0.44 },
  "spring-sprout": { nameZh: "春芽新生", focusY: 0.48 },
  "still-waters": { nameZh: "静水安息", focusY: 0.56 },
  "golden-wheat": { nameZh: "恩典麦浪", focusY: 0.52 },
  "olive-peace": { nameZh: "橄榄平安", focusY: 0.48 },
  "morning-light": { nameZh: "圣光引领", focusY: 0.46 },
  "mountain-hope": { nameZh: "仰望晴山", focusY: 0.48 },
  "meadow-breeze": { nameZh: "青草溪畔", focusY: 0.54 },
  "warm-grace": { nameZh: "暖霞救恩", focusY: 0.50 },
  "clear-path": { nameZh: "光明同行", focusY: 0.54 },
  "gentle-bloom": { nameZh: "向阳花开", focusY: 0.48 },
};

const HYMN_IDS = Object.keys(THEMES);

const PLAYLIST_SPECS = [
  { slug: "praise-and-worship", themeId: "sunrise-praise", label: "赞美敬拜", focusY: 0.44 },
  { slug: "quiet-prayer", themeId: "still-waters", label: "安静祷告", focusY: 0.56 },
  { slug: "peace-and-hope", themeId: "morning-star", label: "平安与盼望", focusY: 0.48 },
  { slug: "grace-and-gratitude", themeId: "golden-wheat", label: "恩典与感恩", focusY: 0.52 },
  { slug: "cross-and-salvation", themeId: "warm-grace", label: "十架与救恩", focusY: 0.50 },
  { slug: "surrender-and-discipleship", themeId: "clear-path", label: "献上与跟随", focusY: 0.54 },
  { slug: "blessings-and-fellowship", themeId: "gentle-bloom", label: "祝福与同行", focusY: 0.48 },
  { slug: "special-recordings", themeId: "morning-light", label: "特别录音", focusY: 0.46 },
];

const FALLBACK_SPECS = [
  { file: "morning.jpg", themeId: "morning-star", focusY: 0.48 },
  { file: "mountains.jpg", themeId: "mountain-hope", focusY: 0.48 },
  { file: "quiet-lake.jpg", themeId: "still-waters", focusY: 0.56 },
];

/**
 * Gently lifts any rare dark shadow brushstroke so perceived luminance never
 * dips below 62 while leaving midtones and luminous highlights untouched.
 */
function liftDarkShadowFloor(rgbBuf) {
  const out = Buffer.from(rgbBuf);
  const floor = 76;
  const knee = 116;
  for (let i = 0; i < out.length; i += 3) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    if (y < knee) {
      // Smooth Hermite lift only in the deepest shadows, preserving warm hue
      const t = Math.max(0, Math.min(1, y / knee));
      const targetY = floor + (knee - floor) * (t * t * (3 - 2 * t));
      const boost = targetY - y;
      out[i] = Math.min(255, Math.round(r + boost * 1.04));
      out[i + 1] = Math.min(255, Math.round(g + boost * 1.01));
      out[i + 2] = Math.min(255, Math.round(b + boost * 0.96));
    }
  }
  return out;
}

async function deriveFromMaster({ themeId, width, height, quality, outPath, focusY }) {
  const masterPath = path.join(MASTER_DIR, `${themeId}.jpg`);
  const hasMaster = fs.existsSync(masterPath);

  if (hasMaster) {
    const meta = await sharp(masterPath).metadata();
    const mw = meta.width ?? 1024;
    const mh = meta.height ?? 1024;
    const targetRatio = width / height;
    let cropW = mw;
    let cropH = mh;
    if (mw / mh > targetRatio) {
      cropW = Math.round(mh * targetRatio);
    } else {
      cropH = Math.round(mw / targetRatio);
    }
    const left = Math.max(0, Math.round((mw - cropW) / 2));
    const maxTop = Math.max(0, mh - cropH);
    const desiredTop = Math.round(mh * (focusY ?? 0.5) - cropH / 2);
    const top = Math.max(0, Math.min(maxTop, desiredTop));

    const { data, info } = await sharp(masterPath)
      .extract({ left, top, width: cropW, height: cropH })
      .resize(width, height, { kernel: sharp.kernel.lanczos3 })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const calibrated = liftDarkShadowFloor(data);

    await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
    await sharp(calibrated, {
      raw: { width: info.width, height: info.height, channels: 3 },
    })
      .jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" })
      .toFile(outPath);
  } else if (!fs.existsSync(outPath)) {
    throw new Error(`Missing both master (${masterPath}) and target (${outPath})`);
  }

  return auditImage(outPath, themeId);
}

async function auditImage(filePath, themeId) {
  const { data, info } = await sharp(filePath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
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
  const rel = path.relative(ROOT, filePath);

  const problems = [];
  if (meanY < 178 || meanY > 236) problems.push(`meanY=${meanY.toFixed(1)} out of [178, 236]`);
  if (darkPct > 0) problems.push(`darkPct=${darkPct.toFixed(3)}% > 0%`);
  if (whitePct >= 35) problems.push(`whitePct=${whitePct.toFixed(1)}% >= 35%`);

  return { rel, themeId, width: info.width, height: info.height, meanY, darkPct, whitePct, problems };
}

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
    `<text x="${padX}" y="52" font-family="PingFang SC, Helvetica Neue, Arial, sans-serif" font-size="28" font-weight="600" fill="#263024">Selah Sunlit Impressionist Hymn Artwork Matrix — 12 Themes (Large + 48dp + 36dp Record)</text>`,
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
      focusY: 0.5,
    })),
    ...PLAYLIST_SPECS.map((spec) => ({
      themeId: spec.themeId,
      width: 930,
      height: 600,
      quality: 86,
      outPath: path.join(PLAYLIST_DIR, `${spec.slug}.jpg`),
      focusY: spec.focusY,
    })),
    ...FALLBACK_SPECS.map((spec) => ({
      themeId: spec.themeId,
      width: 900,
      height: 600,
      quality: 86,
      outPath: path.join(IMAGES_DIR, spec.file),
      focusY: spec.focusY,
    })),
  ];

  const results = [];
  for (const job of jobs) {
    results.push(await deriveFromMaster(job));
  }

  console.log("\n=== Sunlit Impressionist Hymn Artwork Luminance Audit ===");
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
