import { expect, it } from "vitest";
import { WordPronunciation } from "../src/domain/word-pronunciation";

it("falls back to synthesis when dictionary audio fails and reports the actual voice type", async () => {
  const events: string[] = [];
  const speech = new WordPronunciation({
    stop: async () => {},
    playAudio: async () => {
      throw new Error("unavailable");
    },
    speak: async (word) => {
      events.push(word);
    },
  });
  await speech.play("led", "https://example.test/led.mp3", (mode) =>
    events.push(mode),
  );
  expect(events).toEqual(["recording", "synthetic", "led", "idle"]);
});
it("closing or changing the word cancels a pending recording without starting fallback speech", async () => {
  let rejectAudio: (reason: Error) => void = () => {};
  const events: string[] = [];
  const speech = new WordPronunciation({
    stop: async () => {},
    playAudio: () =>
      new Promise<void>((_, reject) => {
        rejectAudio = reject;
      }),
    speak: async () => {
      events.push("spoken");
    },
  });
  const playing = speech.play("word", "https://example.test/word.mp3", (mode) =>
    events.push(mode),
  );
  await Promise.resolve();
  await speech.stop();
  rejectAudio(new Error("stopped"));
  await playing;
  expect(events).toEqual(["recording"]);
});
it("only the most recent rapid tap may start speech", async () => {
  const words: string[] = [];
  const speech = new WordPronunciation({
    stop: async () => {},
    playAudio: async () => {},
    speak: async (word) => {
      words.push(word);
    },
  });
  await Promise.all([
    speech.play("first", undefined, () => {}),
    speech.play("second", undefined, () => {}),
  ]);
  expect(words).toEqual(["second"]);
});

it("plays bundled Thai speech when a dictionary recording is unavailable", async () => {
  const calls: string[] = [];
  const session = new WordPronunciation({
    stop: async () => {},
    bundledAudio: async () => "file:///cache/haeng.m4a",
    playAudio: async (uri) => {
      calls.push(uri);
    },
    speak: async () => {
      throw new Error("No installed Thai voice");
    },
  });
  await session.play("แห่ง", undefined, (mode) => calls.push(mode));
  expect(calls).toEqual(["synthetic", "file:///cache/haeng.m4a", "idle"]);
});
it("stopping a synthetic voice is cancellation, not a playback error", async () => {
  let rejectSpeech: (reason: Error) => void = () => {};
  const speech = new WordPronunciation({
    stop: async () => {},
    playAudio: async () => {},
    speak: () =>
      new Promise<void>((_, reject) => {
        rejectSpeech = reject;
      }),
  });
  const playing = speech.play("word", undefined, () => {});
  await Promise.resolve();
  await speech.stop();
  rejectSpeech(new Error("Stopped"));
  await expect(playing).resolves.toBeUndefined();
});

it("forwards the requested accent to speech synthesis when no recording is available", async () => {
  const spoken: Array<[string, string | undefined]> = [];
  const speech = new WordPronunciation({
    stop: async () => {},
    playAudio: async () => {},
    speak: async (word, accent) => {
      spoken.push([word, accent]);
    },
  });
  await speech.play("genealogy", undefined, () => {}, "uk");
  await speech.play("genealogy", undefined, () => {}, "us");
  expect(spoken).toEqual([
    ["genealogy", "uk"],
    ["genealogy", "us"],
  ]);
});
