import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("expo-audio/package.json"));
const android = "android/src/main/java/expo/modules/audio";

it("builds the patched audio module from source on both native platforms", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  expect(manifest.expo?.autolinking?.android?.buildFromSource).toContain(
    "expo-audio",
  );
  expect(manifest.expo?.autolinking?.ios?.buildFromSource).toContain(
    "expo-audio",
  );
});

// Runtime bridge tests cover queue behavior. These checks guard the native
// hooks that must survive a clean npm install and an Android/iOS rebuild.
it("bridges single-player remote commands on Android", () => {
  const player = readFileSync(join(root, android, "AudioPlayer.kt"), "utf8");
  expect(player).toContain(
    'emit("remoteTrackChange", mapOf("direction" to "next"))',
  );
  expect(player).toContain(
    'emit("remoteTrackChange", mapOf("direction" to "previous"))',
  );
});

it("opens the current playback route from both Android media card APIs", () => {
  const service = readFileSync(
    join(root, android, "service/AudioControlsService.kt"),
    "utf8",
  );
  expect(service).toContain('Uri.parse("selah:///media-playback")');
  expect(service).toContain(".setContentIntent(buildContentIntent())");
  expect(service.match(/setSessionActivity\(it\)/g)).toHaveLength(2);
});

it("prepares stopped Android audio before resuming from app or system controls", () => {
  const player = readFileSync(join(root, android, "AudioPlayer.kt"), "utf8");
  const resume = player.match(/override fun play\(\) \{([\s\S]*?)\n  \}/)?.[1];
  expect(resume).toBeDefined();
  expect(resume).toMatch(
    /if \(ref\.playbackState == Player\.STATE_IDLE\) \{\s*ref\.prepare\(\)/,
  );
  expect(resume).toContain("ref.play()");
  expect(resume!.indexOf("ref.prepare()")).toBeLessThan(
    resume!.indexOf("ref.play()"),
  );
});

it("advertises and intercepts standard Media3 next and previous commands", () => {
  const player = readFileSync(
    join(root, android, "PlayRequestingPlayer.kt"),
    "utf8",
  );
  expect(player).toContain("override fun getAvailableCommands()");
  expect(player).toContain("override fun isCommandAvailable(command: Int)");
  for (const method of [
    "seekToNext",
    "seekToNextMediaItem",
    "seekToPrevious",
    "seekToPreviousMediaItem",
  ])
    expect(player).toContain(`override fun ${method}()`);
  const service = readFileSync(
    join(root, android, "service/AudioControlsService.kt"),
    "utf8",
  );
  expect(service).toContain(
    "onNext = if (playable is AudioPlayer && playable.supportsNextTrack)",
  );
  expect(service).toContain(
    "onPrevious = if (playable is AudioPlayer && playable.supportsPreviousTrack)",
  );
});

it("bridges the same commands on iOS", () => {
  const player = readFileSync(join(root, "ios/AudioPlayer.swift"), "utf8");
  expect(player).toContain(
    'emit(event: "remoteTrackChange", payload: ["direction": "next"])',
  );
  expect(player).toContain(
    'emit(event: "remoteTrackChange", payload: ["direction": "previous"])',
  );
});

it("keeps standard track buttons out of the legacy custom-action slots", () => {
  const service = readFileSync(
    join(root, android, "service/AudioControlsService.kt"),
    "utf8",
  );
  expect(service).toContain("session.setMediaButtonPreferences(emptyList())");
  expect(service).toContain("session.setCustomLayout(emptyList())");
});

it("preserves logical track commands when ExoPlayer reports new available commands", () => {
  const player = readFileSync(
    join(root, android, "service/MetadataInjectingPlayer.kt"),
    "utf8",
  );
  expect(player).toContain(
    "override fun onAvailableCommandsChanged(availableCommands: Player.Commands)",
  );
  expect(player).toContain(
    "listener.onAvailableCommandsChanged(this@MetadataInjectingPlayer.availableCommands)",
  );
});

it("reuses the active Android MediaSession in place and blocks external system stops", () => {
  const service = readFileSync(
    join(root, android, "service/AudioControlsService.kt"),
    "utf8",
  );
  expect(service).toContain("existingSession.setPlayer(sessionPlayer)");
  expect(service).toContain("existingSession.setAvailableCommands(");
  expect(service).toContain(".remove(Player.COMMAND_STOP)");
  expect(service).toContain("notificationUpdateJob?.cancel()");

  const forwarding = readFileSync(
    join(root, android, "PlayRequestingPlayer.kt"),
    "utf8",
  );
  expect(forwarding).toContain("remove(Player.COMMAND_STOP)");
  expect(forwarding).toContain("override fun stop()");
});

it("keeps Android ExoPlayer awake across background transitions with media audio focus", () => {
  const player = readFileSync(join(root, android, "AudioPlayer.kt"), "utf8");
  expect(player).toContain(".setUsage(C.USAGE_MEDIA)");
  expect(player).toContain(".setWakeMode(C.WAKE_MODE_NETWORK)");

  const module = readFileSync(join(root, android, "AudioModule.kt"), "utf8");
  expect(module).toContain(".setUsage(AudioAttributes.USAGE_MEDIA)");
  expect(module).toContain("if (playable.isPlaying || playable.hasActivePlaybackIntent())");
  expect(module).toContain(".retryOnConnectionFailure(true)");
});
