import { beforeEach, expect, it, vi } from "vitest";
import {
  drawPager,
  nativeCommands,
  nativePager,
  nativeSlots,
  pagerFixture,
  resetPager,
  selectNative,
  turnPage,
} from "./helpers/native-reader-pager";
beforeEach(() => {
  resetPager();
  vi.clearAllMocks();
});
it("jumps in place without remounting the native pager and rejects stale events", () => {
  const { props } = pagerFixture();
  const initialSlots = nativeSlots();
  selectNative(600);
  const oldSelected = nativePager().onPageSelected;
  drawPager({ ...props, index: 0 });
  expect(nativeCommands().immediate).toHaveBeenLastCalledWith(0);
  expect(nativeSlots()).toEqual(initialSlots);
  oldSelected?.({ nativeEvent: { position: 601 } } as Parameters<
    NonNullable<typeof oldSelected>
  >[0]);
  // Even a stale event arriving on the new handler before the jump settles is rejected.
  selectNative(601);
  expect(props.onSelect).not.toHaveBeenCalled();
  selectNative(0);
  turnPage(1);
  expect(nativeCommands().animated).toHaveBeenLastCalledWith(1);
  selectNative(1);
  expect(props.onSelect).toHaveBeenCalledExactlyOnceWith({
    bookId: "genesis",
    chapter: 2,
  });
});
it("renders only the jump destination first and warms adjacent chapters after idle", () => {
  vi.useFakeTimers();
  try {
    const { props } = pagerFixture();
    vi.mocked(props.renderPage).mockClear();
    const { html } = drawPager({ ...props, index: 0 });
    expect(html).toContain('data-current="true">1</article>');
    expect(html).not.toContain(">601</article>");
    expect(props.renderPage).toHaveBeenCalledTimes(1);
    expect(props.renderPage).toHaveBeenCalledWith(
      { bookId: "genesis", chapter: 1 },
      true,
    );
    expect(nativeSlots()).toHaveLength(1189);
    expect(props.onSelect).not.toHaveBeenCalled();

    vi.mocked(props.renderPage).mockClear();
    vi.advanceTimersByTime(150);
    drawPager({ ...props, index: 0 });
    expect(props.renderPage).toHaveBeenCalledTimes(3);
    expect(props.renderPage).toHaveBeenCalledWith(
      { bookId: "genesis", chapter: 2 },
      false,
    );
    expect(props.renderPage).toHaveBeenCalledWith(
      { bookId: "genesis", chapter: 3 },
      false,
    );
  } finally {
    vi.useRealTimers();
  }
});
it("waits until a closing chapter picker finishes before warming neighbor chapters", () => {
  vi.useFakeTimers();
  try {
    const { props } = pagerFixture();
    selectNative(600);
    drawPager({ ...props, enabled: false });
    vi.mocked(props.renderPage).mockClear();

    drawPager({ ...props, index: 120, enabled: false });
    expect(nativeCommands().immediate).toHaveBeenLastCalledWith(120);
    expect(props.renderPage).toHaveBeenCalledTimes(1);
    expect(props.renderPage).toHaveBeenCalledWith(
      { bookId: "genesis", chapter: 121 },
      true,
    );

    // Target jump confirmation while modal is still closing clears jump guard without firing onSelect.
    selectNative(120);
    expect(props.onSelect).not.toHaveBeenCalled();

    // Still disabled: neighbors must not mount during the sheet close animation.
    vi.mocked(props.renderPage).mockClear();
    vi.advanceTimersByTime(300);
    drawPager({ ...props, index: 120, enabled: false });
    expect(props.renderPage).toHaveBeenCalledTimes(1);

    // Once the sheet finishes closing, neighbors warm up after idle.
    drawPager({ ...props, index: 120, enabled: true });
    vi.mocked(props.renderPage).mockClear();
    vi.advanceTimersByTime(150);
    drawPager({ ...props, index: 120, enabled: true });
    expect(props.renderPage).toHaveBeenCalledTimes(5);
  } finally {
    vi.useRealTimers();
  }
});
it("crosses book boundaries using the stable global native chapter mapping", () => {
  const pages = [
    { bookId: "genesis", chapter: 1 },
    { bookId: "genesis", chapter: 2 },
    { bookId: "exodus", chapter: 1 },
    { bookId: "exodus", chapter: 2 },
  ];
  const { props } = pagerFixture(1, 4, pages);
  selectNative(1);
  selectNative(2);
  selectNative(1);
  expect(props.onSelect).toHaveBeenNthCalledWith(1, pages[2]);
  expect(props.onSelect).toHaveBeenNthCalledWith(2, pages[1]);
});

it("keeps the committed native stream valid when a chapter render is abandoned", () => {
  const { props } = pagerFixture();
  selectNative(600);
  const committed = nativePager().onPageSelected!;
  expect(() =>
    drawPager({
      ...props,
      index: 602,
      renderPage: () => {
        throw new Error("abandoned render");
      },
    }),
  ).toThrow("abandoned render");
  committed({ nativeEvent: { position: 601 } } as Parameters<
    typeof committed
  >[0]);
  expect(props.onSelect).toHaveBeenCalledExactlyOnceWith({
    bookId: "genesis",
    chapter: 602,
  });
});
it("keeps accepting native pages while its controlled chapter update is propagating", () => {
  const { props } = pagerFixture();
  selectNative(600);
  selectNative(601);
  drawPager(props);
  selectNative(602);
  expect(props.onSelect).toHaveBeenLastCalledWith({
    bookId: "genesis",
    chapter: 603,
  });
  expect(nativeCommands().immediate).not.toHaveBeenCalled();
});
