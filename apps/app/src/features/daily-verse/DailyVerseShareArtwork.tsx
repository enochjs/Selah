import React, { useRef, type Ref, type ElementRef } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { dailyVerseArtworkForShare } from "../../data/daily-verse-artwork";
import { focusCropFrame } from "./DailyVerseCard";
import {
  layoutShareText,
  shareGradientLocations,
  shareImageGradient,
  shareInk,
  shareMutedInk,
  sharePaper,
  scriptureBackdropGradient,
  scriptureBackdropLocations,
  type DailyVerseSharePayload,
  type ShareImageFormat,
} from "../../domain/daily-verse-sharing";
import { fonts } from "../../shared/theme";

export function DailyVerseShareArtwork({
  payload,
  format,
  captureRef,
  onReady,
  onError,
}: {
  payload: DailyVerseSharePayload;
  format: ShareImageFormat;
  captureRef: Ref<ElementRef<typeof View>>;
  onReady: () => void;
  onError: () => void;
}) {
  const layout = layoutShareText(payload, format);
  const textStyle = { color: shareInk };
  const artwork = dailyVerseArtworkForShare(payload.date, payload.artworkId);
  const photoCrop = focusCropFrame(
    layout.width,
    layout.photoHeight,
    artwork.width,
    artwork.height,
    artwork.focusY,
  );
  const imagesReady = useRef({ backdrop: false, artwork: false });
  const finishImage = (layer: keyof typeof imagesReady.current) => {
    imagesReady.current[layer] = true;
    if (imagesReady.current.backdrop && imagesReady.current.artwork) onReady();
  };
  return (
    <View
      ref={captureRef}
      collapsable={false}
      style={{
        width: layout.width,
        height: layout.height,
        backgroundColor: sharePaper,
        overflow: "hidden",
      }}
    >
      <Image
        source={artwork.backdrop}
        resizeMode="cover"
        fadeDuration={0}
        onLoad={() => finishImage("backdrop")}
        onError={() => finishImage("backdrop")}
        style={[
          StyleSheet.absoluteFill,
          { width: layout.width, height: layout.height },
        ]}
      />
      <LinearGradient
        colors={scriptureBackdropGradient}
        locations={scriptureBackdropLocations}
        style={{
          position: "absolute",
          top: 0,
          width: layout.width,
          height: layout.photoY,
        }}
      />
      <View
        style={{
          position: "absolute",
          top: layout.photoY,
          left: 0,
          width: layout.width,
          height: layout.photoHeight,
          overflow: "hidden",
        }}
      >
        <Image
          source={artwork.image}
          resizeMode="cover"
          fadeDuration={0}
          onLoad={() => finishImage("artwork")}
          onError={onError}
          style={{
            position: "absolute",
            left: photoCrop.left,
            top: photoCrop.top,
            width: photoCrop.width,
            height: photoCrop.height,
          }}
        />
      </View>
      <LinearGradient
        colors={shareImageGradient}
        locations={shareGradientLocations}
        style={{
          position: "absolute",
          top: layout.photoY,
          width: layout.width,
          height: layout.photoBlendHeight,
        }}
      />
      <Text
        allowFontScaling={false}
        style={{
          ...textStyle,
          position: "absolute",
          top: 90,
          left: 96,
          fontSize: 24,
          letterSpacing: 5,
        }}
      >
        SELAH · 每日经文
      </Text>
      {layout.blocks.map((block, i) => (
        <View
          key={i}
          style={{ position: "absolute", left: 96, top: block.y, width: 888 }}
        >
          <Text
            allowFontScaling={false}
            style={{
              ...textStyle,
              fontSize: 20,
              color: shareMutedInk,
              marginBottom: 12,
            }}
          >
            {i === 0 ? layout.primaryVersion : layout.secondaryVersion}
          </Text>
          {block.lines.map((line, j) => (
            <Text
              allowFontScaling={false}
              key={j}
              style={{
                ...textStyle,
                fontSize: block.fontSize,
                lineHeight: block.lineHeight,
                color: block.secondary ? shareMutedInk : shareInk,
                fontFamily:
                  (i === 0) === (payload.primaryLocale === "en")
                    ? fonts.serif
                    : fonts.scriptureZh,
              }}
            >
              {line || " "}
            </Text>
          ))}
        </View>
      ))}
      <Text
        allowFontScaling={false}
        style={{
          ...textStyle,
          position: "absolute",
          top: layout.referenceY,
          left: 96,
          fontSize: 28,
        }}
      >
        {payload.reference}
      </Text>
      <Text
        allowFontScaling={false}
        style={{
          ...textStyle,
          position: "absolute",
          top: layout.dateY,
          left: 96,
          fontSize: 22,
          color: shareMutedInk,
        }}
      >
        {payload.date} · Selah
      </Text>
    </View>
  );
}
