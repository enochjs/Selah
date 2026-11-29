import React, {
  startTransition,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, View } from "react-native";
import PagerView, { type PagerViewRef } from "react-native-pager-view";
import { ChapterPagination } from "./chapter-pagination";
import type { ChapterPagerProps } from "./chapter-pager-props";

const pageStyle = { width: "100%", height: "100%" } as const;
const textRadius = 2;

/** Native page identities never move when cached chapter text changes. */
export const ChapterPager = React.memo(function ChapterPager(
  props: ChapterPagerProps,
) {
  const [navigation, setNavigation] = useState(() => ({
    controlledIndex: props.index,
    model: new ChapterPagination(props.pages, props.index),
    generation: 0,
  }));
  if (props.index !== navigation.controlledIndex) {
    const externalJump = props.index !== navigation.model.index;
    // Only React state changes during render. Aborted work cannot invalidate
    // the currently mounted native view or mutate its navigation model.
    setNavigation({
      controlledIndex: props.index,
      model: externalJump
        ? new ChapterPagination(props.pages, props.index, true)
        : navigation.model,
      generation: navigation.generation + (externalJump ? 1 : 0),
    });
    return null;
  }
  const { model, generation } = navigation;
  return (
    <NativeChapterPager
      {...props}
      model={model}
      generation={generation}
      isCurrentStream={model.captureEventStream()}
    />
  );
});

function NativeChapterPager({
  pages,
  index,
  enabled,
  onBeforeChange,
  onSelect,
  renderPage,
  ref,
  model,
  generation,
  isCurrentStream: isModelStream,
}: ChapterPagerProps & {
  model: ChapterPagination;
  generation: number;
  isCurrentStream: () => boolean;
}) {
  const pager = useRef<PagerViewRef>(null);
  const mounted = useRef(true);
  const committedGeneration = useRef(generation);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [cache, setCache] = useState(() => ({
    center: index,
    radius: 0,
    generation,
  }));
  // On an external chapter jump, mount only the destination chapter first so
  // the sheet dismiss and pager jump complete immediately, then warm neighbors.
  const activeCenter = cache.generation === generation ? cache.center : index;
  const activeRadius = cache.generation === generation ? cache.radius : 0;
  const cacheCenterNow = useRef(activeCenter);
  const cacheRadiusNow = useRef(activeRadius);
  const visiblePage = useRef(index);
  const requestedPage = useRef(index);
  const requestPending = useRef(false);
  const prepared = useRef(false);
  const enabledNow = useRef(enabled);
  const reducedMotion = useRef(false);
  const warming = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCurrentStream = useCallback(
    () =>
      mounted.current &&
      committedGeneration.current === generation &&
      isModelStream(),
    [generation, isModelStream],
  );
  const prepareAround = useCallback((position: number, deferred = false) => {
    const currentGeneration = committedGeneration.current;
    if (
      cacheCenterNow.current === position &&
      cacheRadiusNow.current === textRadius
    )
      return;
    cacheCenterNow.current = position;
    cacheRadiusNow.current = textRadius;
    const update = () =>
      setCache({
        center: position,
        radius: textRadius,
        generation: currentGeneration,
      });
    if (deferred) startTransition(update);
    else update();
  }, []);
  useLayoutEffect(() => {
    enabledNow.current = enabled;
    const jumped = committedGeneration.current !== generation;
    committedGeneration.current = generation;
    if (jumped) {
      if (warming.current) clearTimeout(warming.current);
      warming.current = null;
      cacheCenterNow.current = model.index;
      cacheRadiusNow.current = 0;
      requestedPage.current = model.index;
      requestPending.current = false;
      visiblePage.current = model.index;
      prepared.current = false;
      pager.current?.setPageWithoutAnimation(model.index);
      return;
    }
    if (!enabled) {
      if (warming.current) clearTimeout(warming.current);
      warming.current = null;
      if (cacheRadiusNow.current > 0) prepareAround(model.index);
      requestedPage.current = model.index;
      requestPending.current = false;
      visiblePage.current = model.index;
      prepared.current = false;
      pager.current?.setPageWithoutAnimation(model.index);
    }
  }, [enabled, generation, model, prepareAround]);
  useEffect(() => {
    if (!enabled || activeRadius >= textRadius) return;
    if (warming.current) clearTimeout(warming.current);
    warming.current = setTimeout(() => {
      warming.current = null;
      if (mounted.current && isCurrentStream() && enabledNow.current)
        prepareAround(visiblePage.current, true);
    }, 150);
    return () => {
      if (warming.current) {
        clearTimeout(warming.current);
        warming.current = null;
      }
    };
  }, [enabled, activeRadius, generation, isCurrentStream, prepareAround]);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) reducedMotion.current = value;
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        reducedMotion.current = value;
      },
    );
    return () => {
      active = false;
      subscription.remove();
      if (warming.current) clearTimeout(warming.current);
    };
  }, []);
  useImperativeHandle(
    ref,
    () => ({
      turn: (direction) => {
        const target = requestedPage.current + direction;
        if (
          !mounted.current ||
          !enabledNow.current ||
          !isCurrentStream() ||
          !pages[target]
        )
          return;
        model.beginDrag();
        prepareAround(target);
        requestedPage.current = target;
        requestPending.current = true;
        if (!prepared.current) {
          onBeforeChange();
          prepared.current = true;
        }
        if (reducedMotion.current)
          pager.current?.setPageWithoutAnimation(target);
        else pager.current?.setPage(target);
      },
    }),
    [pages, model, prepareAround, isCurrentStream, onBeforeChange],
  );
  const emptySlots = useMemo(
    () =>
      pages.map((page) => (
        <View
          key={`${page.bookId}:${page.chapter}`}
          collapsable={false}
          style={pageStyle}
        />
      )),
    [pages],
  );

  return (
    <PagerView
      ref={pager}
      style={{ flex: 1 }}
      initialPage={index}
      scrollEnabled={enabled}
      offscreenPageLimit={1}
      overScrollMode="never"
      overdrag={false}
      layoutDirection="ltr"
      onPageScroll={(event) => {
        if (!mounted.current || !isCurrentStream() || !enabledNow.current)
          return;
        const { position, offset } = event.nativeEvent;
        const nextVisible = Math.round(position + offset);
        if (model.isProtectingTarget() && nextVisible !== model.index) return;
        visiblePage.current = nextVisible;
        // Prepare necessary pages even if repeated drags interrupt every idle.
        if (
          cacheRadiusNow.current < textRadius ||
          Math.abs(visiblePage.current - cacheCenterNow.current) >= textRadius
        )
          prepareAround(visiblePage.current);
      }}
      onPageScrollStateChanged={(event) => {
        if (!mounted.current || !isCurrentStream() || !enabledNow.current)
          return;
        const state = event.nativeEvent.pageScrollState;
        if (state === "dragging") {
          if (warming.current) clearTimeout(warming.current);
          warming.current = null;
          model.beginDrag();
          if (cacheRadiusNow.current < textRadius)
            prepareAround(visiblePage.current);
          requestedPage.current = visiblePage.current;
          requestPending.current = false;
          if (!prepared.current) {
            onBeforeChange();
            prepared.current = true;
          }
        } else if (state === "idle") {
          prepared.current = false;
          if (warming.current) clearTimeout(warming.current);
          warming.current = setTimeout(() => {
            warming.current = null;
            if (mounted.current && isCurrentStream() && enabledNow.current)
              prepareAround(visiblePage.current, true);
          }, 150);
        }
      }}
      onPageSelected={(event) => {
        if (!mounted.current || !isCurrentStream()) return;
        if (!enabledNow.current) {
          // Accept only the target confirmation from an in-place jump while
          // a modal is closing; never advance to another chapter while blocked.
          if (event.nativeEvent.position === model.index)
            model.select(event.nativeEvent.position);
          return;
        }
        const page = model.select(event.nativeEvent.position);
        visiblePage.current = model.index;
        if (!requestPending.current || model.index === requestedPage.current) {
          requestedPage.current = model.index;
          requestPending.current = false;
        }
        if (!page) return;
        if (!prepared.current) onBeforeChange();
        prepared.current = false;
        onSelect(page);
      }}
    >
      {pages.map((page, position) =>
        position === index ||
        Math.abs(position - activeCenter) <= activeRadius ? (
          <View
            key={`${page.bookId}:${page.chapter}`}
            collapsable={false}
            style={pageStyle}
          >
            {renderPage(page, position === index)}
          </View>
        ) : (
          emptySlots[position]
        ),
      )}
    </PagerView>
  );
}
