import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AppState,
  type ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useFocusEffect } from "expo-router";
import type { VerseLayout } from "../../domain/reading";
import { ReadingViewport } from "./reading-viewport";
import { flushAppStorage, useAppStore } from "../../state/app-store";

export function useReadingProgress(
  bookId: string,
  chapter: number,
  scrollRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>,
  topInset = 0,
) {
  const request = useAppStore((s) =>
    s.readingRequest?.bookId === bookId && s.readingRequest.chapter === chapter
      ? s.readingRequest
      : null,
  );
  const focused = useRef(false);
  const mounted = useRef(false);
  const active = useRef(AppState.currentState === "active");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordWindowTask = useRef<{
    kind: "frame" | "timeout";
    id: number | ReturnType<typeof setTimeout>;
  } | null>(null);
  const isCurrentChapter = useCallback(() => {
    const state = useAppStore.getState();
    return state.bookId === bookId && state.chapter === chapter;
  }, [bookId, chapter]);
  const [viewport] = useState(() => {
    const state = useAppStore.getState();
    const position = state.readingRequest ?? state.readingPosition;
    return new ReadingViewport(
      position.bookId === bookId && position.chapter === chapter
        ? position
        : {
            bookId,
            chapter,
            verse: isCurrentChapter() ? Math.max(1, state.selectedVerse) : 1,
            offset: 0,
          },
      topInset,
    );
  });
  // Render plain verse text on the initial frame, then attach per-word long-press
  // spans in a transition after paint so opening or jumping chapters stays crisp.
  const [wordWindow, setWordWindow] = useState<{ first: number; last: number }>(
    { first: 0, last: -1 },
  );
  const applyWordWindow = useCallback(() => {
    wordWindowTask.current = null;
    if (!mounted.current) return;
    const next = viewport.wordWindow();
    startTransition(() => {
      setWordWindow((previous) =>
        previous.first === next.first && previous.last === next.last
          ? previous
          : next,
      );
    });
  }, [viewport]);
  const refreshWordWindow = useCallback(() => {
    if (!mounted.current || wordWindowTask.current !== null) return;
    if (typeof requestAnimationFrame === "function")
      wordWindowTask.current = {
        kind: "frame",
        id: requestAnimationFrame(applyWordWindow),
      };
    else
      wordWindowTask.current = {
        kind: "timeout",
        id: setTimeout(applyWordWindow, 0),
      };
  }, [applyWordWindow]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!focused.current || !active.current || !isCurrentChapter()) return;
    const position = viewport.position();
    if (!position) return;
    const previous = useAppStore.getState().readingPosition;
    if (
      position.bookId !== previous.bookId ||
      position.chapter !== previous.chapter ||
      position.verse !== previous.verse ||
      Math.abs(position.offset - previous.offset) > 1
    )
      useAppStore.getState().saveReadingPosition(position);
  }, [viewport, isCurrentChapter]);

  const applyRestoration = useCallback(
    (y: number | null) => {
      if (y === null) return;
      scrollRef.current?.scrollTo({ y, animated: false });
      if (useAppStore.getState().readingRequest === viewport.restoredTarget)
        useAppStore.setState({ readingRequest: null });
      flush();
    },
    [scrollRef, viewport, flush],
  );

  useLayoutEffect(() => {
    applyRestoration(viewport.setTopInset(topInset));
  }, [topInset, viewport, applyRestoration]);

  useEffect(() => {
    if (request?.bookId === bookId && request.chapter === chapter)
      applyRestoration(viewport.request(request));
  }, [request, bookId, chapter, viewport, applyRestoration]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        flush();
        focused.current = false;
      };
    }, [flush]),
  );

  useEffect(() => {
    mounted.current = true;
    refreshWordWindow();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        flush();
        // The app may be killed while backgrounded; do not leave the latest
        // reading position waiting in the deferred write queue.
        void flushAppStorage().catch((error) => {
          console.warn("Could not save reading position", error);
        });
      }
      active.current = state === "active";
    });
    return () => {
      mounted.current = false;
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
      if (wordWindowTask.current) {
        if (
          wordWindowTask.current.kind === "frame" &&
          typeof cancelAnimationFrame === "function"
        )
          cancelAnimationFrame(wordWindowTask.current.id as number);
        else clearTimeout(wordWindowTask.current.id);
        wordWindowTask.current = null;
      }
    };
  }, [flush, refreshWordWindow]);

  const isForeground = useCallback(
    () => focused.current && active.current && isCurrentChapter(),
    [isCurrentChapter],
  );
  const scrollToVerse = useCallback(
    (number: number) => {
      const y = viewport.verseY(number);
      if (y !== undefined)
        scrollRef.current?.scrollTo({
          y: Math.max(0, y - topInset - 20),
          animated: true,
        });
    },
    [scrollRef, viewport, topInset],
  );

  const registerVerse = useCallback(
    (row: VerseLayout) => {
      applyRestoration(viewport.layoutVerse(row));
      refreshWordWindow();
    },
    [applyRestoration, viewport, refreshWordWindow],
  );
  const preservePosition = useCallback(
    () => applyRestoration(viewport.preservePosition()),
    [applyRestoration, viewport],
  );
  return {
    wordWindow,
    registerVerse,
    scrollToVerse,
    onLayout: (height: number) => {
      applyRestoration(viewport.layoutViewport(height));
      refreshWordWindow();
    },
    onContentSizeChange: (_width: number, height: number) => {
      applyRestoration(viewport.layoutContent(height));
      refreshWordWindow();
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!focused.current || !active.current || !isCurrentChapter()) return;
      viewport.scrolled(event.nativeEvent.contentOffset.y);
      refreshWordWindow();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 180);
    },
    flush,
    preservePosition,
    isForeground,
  };
}
