import type { ElementRef, RefObject } from "react";
import type { View } from "react-native";
import { Asset } from "expo-asset";
import * as artworkData from "../../data/daily-verse-artwork";
import {
  layoutShareText,
  shareGradientLocations,
  shareImageFilename,
  shareImageGradient,
  shareInk,
  shareMutedInk,
  sharePaper,
  scriptureBackdropGradient,
  scriptureBackdropLocations,
  type DailyVerseSharePayload,
  type ShareImageFormat,
} from "../../domain/daily-verse-sharing";
export interface PreparedShareImage {
  uri: string;
  share: () => Promise<void>;
  save?: () => void;
  dispose: () => void;
}
async function loadImage(
  background: ReturnType<typeof artworkData.dailyVerseArtwork>,
) {
  const backgroundUri =
    typeof background === "number" || typeof background === "string"
      ? Asset.fromModule(background).uri
      : "uri" in background
        ? background.uri
        : undefined;
  if (!backgroundUri)
    throw new Error("背景图片加载失败 / Could not load background image");
  const response = await fetch(backgroundUri);
  if (!response.ok)
    throw new Error("背景图片加载失败 / Could not load background image");
  const sourceUrl = URL.createObjectURL(await response.blob());
  const image = new Image();
  image.src = sourceUrl;
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
  return image;
}

export async function prepareShareImage(
  payload: DailyVerseSharePayload,
  format: ShareImageFormat,
  _ref: RefObject<ElementRef<typeof View> | null>,
): Promise<PreparedShareImage> {
  const [image, backdrop] = await Promise.all([
    loadImage(artworkData.dailyVerseArtwork(payload.date, payload.artworkId)),
    loadImage(artworkData.dailyVerseBackdrop(payload.date, payload.artworkId)),
    document.fonts.ready,
  ]);
  let focusY = 0.5;
  try {
    focusY = artworkData.dailyVerseArtworkForShare(
      payload.date,
      payload.artworkId,
    ).focusY;
  } catch {
    focusY = 0.5;
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error("此浏览器无法生成图片 / Image export is unavailable");
  const measure = (text: string, size: number) => {
    context.font = `${size}px sans-serif`;
    return context.measureText(text).width;
  };
  const layout = layoutShareText(payload, format, measure);
  canvas.width = layout.width;
  canvas.height = layout.height;
  context.fillStyle = sharePaper;
  context.fillRect(0, 0, layout.width, layout.height);
  const drawArtwork = (
    image: HTMLImageElement,
    y: number,
    height: number,
    verticalFocus = 0.5,
  ) => {
    const scale = Math.max(layout.width / image.width, height / image.height);
    const cropWidth = layout.width / scale;
    const cropHeight = height / scale;
    const clampedFocus = Math.min(1, Math.max(0, verticalFocus));
    context.drawImage(
      image,
      (image.width - cropWidth) / 2,
      (image.height - cropHeight) * clampedFocus,
      cropWidth,
      cropHeight,
      0,
      y,
      layout.width,
      height,
    );
  };
  const drawGradient = (
    y: number,
    height: number,
    colors: readonly string[],
    stops: readonly number[],
  ) => {
    const gradient = context.createLinearGradient(0, y, 0, y + height);
    colors.forEach((color, i) => gradient.addColorStop(stops[i], color));
    context.fillStyle = gradient;
    context.fillRect(0, y, layout.width, height);
  };
  drawArtwork(backdrop, 0, layout.height);
  drawGradient(
    0,
    layout.photoY,
    scriptureBackdropGradient,
    scriptureBackdropLocations,
  );
  drawArtwork(image, layout.photoY, layout.photoHeight, focusY);
  drawGradient(
    layout.photoY,
    layout.photoBlendHeight,
    shareImageGradient,
    shareGradientLocations,
  );
  context.textBaseline = "top";
  const draw = (
    text: string,
    size: number,
    y: number,
    color = shareInk,
    family = "sans-serif",
  ) => {
    context.fillStyle = color;
    context.font = `${size}px ${family}`;
    context.fillText(text, 96, y);
  };
  draw("SELAH · 每日经文", 24, 90);
  layout.blocks.forEach((block, i) => {
    draw(
      i === 0 ? layout.primaryVersion : layout.secondaryVersion,
      20,
      block.y,
      shareMutedInk,
    );
    block.lines.forEach((line, j) =>
      draw(
        line,
        block.fontSize,
        block.y + 32 + j * block.lineHeight,
        block.secondary ? shareMutedInk : shareInk,
        (i === 0) === (payload.primaryLocale === "en") ? "serif" : "sans-serif",
      ),
    );
  });
  draw(payload.reference, 28, layout.referenceY);
  draw(`${payload.date} · Selah`, 22, layout.dateY, shareMutedInk);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) =>
        value
          ? resolve(value)
          : reject(new Error("图片生成失败 / Could not create image")),
      "image/png",
    ),
  );
  const file = new File([blob], shareImageFilename(payload, format), {
    type: "image/png",
  });
  const uri = URL.createObjectURL(blob);
  const save = () => {
    // Independent URL lets browser navigation finish after dialog disposal.
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
  };
  return {
    uri,
    save,
    async share() {
      // The pending operation owns this File even when the preview is disposed.
      const capturedFile = file;
      if (navigator.canShare?.({ files: [capturedFile] })) {
        await navigator.share({
          files: [capturedFile],
          title: "Selah · 每日经文",
        });
      } else save();
    },
    dispose() {
      URL.revokeObjectURL(uri);
    },
  };
}
