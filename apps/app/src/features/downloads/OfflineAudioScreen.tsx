import React, { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ActivityIndicator, View } from "react-native";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { bibleRepository } from "../../data/bible-repository";
import type { Book, Locale } from "../../domain/models";
import type {
  ChapterDownload,
  DownloadScope,
} from "../../domain/offline-audio";
import {
  initialOfflineAudioTab,
  type DownloadParams,
  type OfflineAudioTab,
} from "../../domain/offline-audio-selection";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Eyebrow, IconButton, Panel, Txt } from "../../shared/ui";
import { useOfflineAudioCatalog } from "./OfflineAudioProvider";
import { DownloadBookDialog } from "./DownloadBookDialog";
import {
  DownloadConfirmDialog,
  type DownloadCandidate,
} from "./DownloadConfirmDialog";
import { DeleteBookAudioDialog } from "./DeleteBookAudioDialog";
import { OfflineAudioTabs } from "./OfflineAudioTabs";
import { OfflineBibleTab } from "./OfflineBibleTab";
import { OfflineDownloadProgressBar } from "./OfflineDownloadProgressBar";
import { OfflineHymnsSection } from "./OfflineHymnsSection";

const tabStorageKey = "selah-offline-audio-tab-v1";

export function OfflineAudioScreen() {
  const { colors: c } = useTheme();
  const focused = useIsFocused();
  const params = useLocalSearchParams<DownloadParams>();
  const { bi } = useI18n();
  const { state, initializationError, retryInitialization } =
    useOfflineAudioCatalog();
  // Download confirmations describe a navigation request, not persistent tab
  // state. Remount them on return so repeating the same request prepares again.
  if (!focused) return null;
  if (!state.ready)
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 20,
        }}
      >
        {initializationError ? (
          <>
            <Txt>
              {bi("离线资料暂时无法读取", "Could not read offline audio")}
            </Txt>
            <Button onPress={retryInitialization}>{bi("重试", "Retry")}</Button>
          </>
        ) : (
          <>
            <ActivityIndicator color={c.primary} />
            <Txt>{bi("正在读取离线资料", "Loading offline audio")}</Txt>
          </>
        )}
        <Button secondary onPress={() => router.push("/me")}>
          {bi("返回我的", "Back to My space")}
        </Button>
      </View>
    );
  return <OfflineAudioContent key={JSON.stringify(params)} params={params} />;
}

function OfflineAudioContent({ params }: { params: DownloadParams }) {
  const { colors: c } = useTheme();
  const { bi, locale: interfaceLocale } = useI18n();
  const initialLocale = useAppStore((s) => s.primaryLocale);
  const { state, prepare, enqueue, pause, resume, remove } =
    useOfflineAudioCatalog();
  const [requestedLocale] = useState<Locale>(() =>
    params.locale === "en" || params.locale === "zh"
      ? params.locale
      : initialLocale,
  );
  const books = bibleRepository.listBooks();
  const requestedBook =
    typeof params.bookId === "string"
      ? books.find((book) => book.id === params.bookId)
      : undefined;
  const requestedChapter =
    typeof params.chapter === "string" && /^\d+$/.test(params.chapter)
      ? Number(params.chapter)
      : 0;
  const hasChapterRequest =
    params.bookId !== undefined || params.chapter !== undefined;
  const validChapterRequest =
    requestedBook !== undefined &&
    Number.isSafeInteger(requestedChapter) &&
    requestedChapter > 0 &&
    requestedChapter <= requestedBook.chapters.length &&
    (params.locale === undefined ||
      params.locale === "en" ||
      params.locale === "zh");
  const [tab, setTab] = useState(() =>
    initialOfflineAudioTab(params, null, initialLocale),
  );
  const [locale, setLocale] = useState<Locale>(requestedLocale);
  const hasInteracted = useRef(false);
  const [wifiOnly, setWifiOnly] = useState(true);
  const [choosingBook, setChoosingBook] = useState(false);
  const [preparing, setPreparing] = useState(
    hasChapterRequest && validChapterRequest,
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(() =>
    hasChapterRequest && !validChapterRequest
      ? bi(
          "无法找到指定章节，请重新选择下载范围。",
          "This chapter could not be found. Choose a download selection below.",
        )
      : null,
  );
  const [candidate, setCandidate] = useState<DownloadCandidate | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const preparingRef = useRef(preparing);
  const busyRef = useRef(false);
  const choosingBookRef = useRef(false);
  const pendingCandidate = useRef<DownloadCandidate | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pendingCandidate.current = null;
    };
  }, []);
  const [deleting, setDeleting] = useState<{
    book: Book;
    chapters: ChapterDownload[];
  } | null>(null);
  const requestKey = JSON.stringify([
    params.bookId,
    params.chapter,
    params.locale,
    requestedLocale,
  ]);
  const preparedRequest = useRef<string | null>(null);
  useEffect(() => {
    if (
      !state.ready ||
      !hasChapterRequest ||
      !validChapterRequest ||
      !requestedBook ||
      preparedRequest.current === requestKey
    )
      return;
    preparedRequest.current = requestKey;
    void prepare(
      { kind: "chapter", bookId: requestedBook.id, chapter: requestedChapter },
      requestedLocale,
    )
      .then((plan) => {
        if (!mounted.current || preparedRequest.current !== requestKey) return;
        if (!plan.chapters.length) {
          setNotice(
            bi(
              "本章暂无可下载的音频。",
              "No audio is available to download for this chapter.",
            ),
          );
          return;
        }
        const bookName =
          interfaceLocale === "zh" ? requestedBook.zh : requestedBook.en;
        setCandidate({
          plan,
          label: `${bookName} ${requestedChapter}`,
          locale: requestedLocale,
        });
      })
      .catch(() => {
        if (mounted.current && preparedRequest.current === requestKey)
          setNotice(
            bi(
              "暂时无法获取下载清单，请检查网络后重试。",
              "Could not prepare the download. Check your connection and try again.",
            ),
          );
      })
      .finally(() => {
        if (mounted.current && preparedRequest.current === requestKey) {
          preparingRef.current = false;
          setPreparing(false);
        }
      });
  }, [
    state.ready,
    hasChapterRequest,
    requestKey,
    validChapterRequest,
    requestedBook,
    requestedChapter,
    requestedLocale,
    prepare,
    bi,
    interfaceLocale,
  ]);

  const hasRouteSelection =
    hasChapterRequest || params.locale === "en" || params.locale === "zh";
  useEffect(() => {
    if (hasRouteSelection) return;
    let cancelled = false;
    void AsyncStorage.getItem(tabStorageKey)
      .then((saved) => {
        if (cancelled || hasInteracted.current) return;
        const previous = initialOfflineAudioTab({}, saved, requestedLocale);
        setTab(previous);
        if (previous !== "hymns") setLocale(previous);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hasRouteSelection, requestedLocale]);

  const title = (book: Book) => bi(book.zh, book.en);
  const canSelect = (next: OfflineAudioTab) =>
    next === "hymns" ||
    next === locale ||
    (!preparing && !busy && !choosingBook && !candidate && !deleting);
  function selectTab(next: OfflineAudioTab) {
    if (
      next !== "hymns" &&
      next !== locale &&
      (preparingRef.current ||
        busyRef.current ||
        choosingBookRef.current ||
        candidate ||
        deleting)
    )
      return;
    hasInteracted.current = true;
    setTab(next);
    if (next !== "hymns") setLocale(next);
    void AsyncStorage.setItem(tabStorageKey, next).catch(() => {});
  }

  function openBookChooser() {
    if (preparingRef.current || busyRef.current || choosingBookRef.current)
      return;
    hasInteracted.current = true;
    choosingBookRef.current = true;
    pendingCandidate.current = null;
    setPrepareError(null);
    setSelectedBookId(null);
    setChoosingBook(true);
  }
  async function run(
    action: () => Promise<void>,
    success?: string,
    inDialog = false,
  ) {
    if (busyRef.current) return;
    hasInteracted.current = true;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    setDialogError(null);
    try {
      await action();
      if (mounted.current && success) setNotice(success);
    } catch {
      if (!mounted.current) return;
      const showError = inDialog ? setDialogError : setNotice;
      showError(
        bi(
          "操作未完成，请重试。",
          "The action could not be completed. Please retry.",
        ),
      );
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function prepareDownload(scope: DownloadScope, label: string) {
    if (preparingRef.current || busyRef.current || pendingCandidate.current)
      return;
    hasInteracted.current = true;
    preparingRef.current = true;
    setPreparing(true);
    setNotice(null);
    setPrepareError(null);
    setDialogError(null);
    const fromBook = choosingBookRef.current;
    if (scope.kind === "book") setSelectedBookId(scope.bookId);
    const showError = fromBook ? setPrepareError : setNotice;
    try {
      const plan = await prepare(scope, locale);
      if (!mounted.current) return;
      if (plan.chapters.length === 0) {
        showError(
          bi(
            "此范围暂无可下载的音频。",
            "No audio is available to download for this selection.",
          ),
        );
      } else {
        const next = { plan, label, locale };
        if (fromBook) {
          pendingCandidate.current = next;
          setChoosingBook(false);
        } else {
          setCandidate(next);
        }
      }
    } catch {
      if (!mounted.current) return;
      showError(
        bi(
          "暂时无法获取下载清单，请检查网络后重试。",
          "Could not prepare the download. Check your connection and try again.",
        ),
      );
    } finally {
      if (mounted.current) {
        preparingRef.current = false;
        setPreparing(false);
      }
    }
  }

  function closeBookChooser() {
    if (preparingRef.current) return;
    pendingCandidate.current = null;
    setChoosingBook(false);
  }

  function bookChooserDismissed() {
    choosingBookRef.current = false;
    const next = pendingCandidate.current;
    pendingCandidate.current = null;
    if (mounted.current && next) setCandidate(next);
  }

  function closeConfirmation() {
    if (busyRef.current) return;
    setCandidate(null);
    setDialogError(null);
  }

  async function confirmDownload() {
    if (
      !candidate ||
      (candidate.plan.availableBytes !== null &&
        candidate.plan.bytes > candidate.plan.availableBytes)
    )
      return;
    await run(
      async () => {
        await enqueue(candidate.plan, wifiOnly);
        if (mounted.current) setCandidate(null);
      },
      bi(
        "下载已加入队列，可在此查看进度。",
        "Added to downloads. Follow progress here.",
      ),
      true,
    );
  }

  function closeDeletion() {
    if (busyRef.current) return;
    setDeleting(null);
    setDialogError(null);
  }

  async function confirmDeletion() {
    if (!deleting) return;
    await run(
      async () => {
        await remove(deleting.chapters.map((entry) => entry.key));
        if (mounted.current) setDeleting(null);
      },
      bi("已删除此书卷音频。", "Book audio deleted."),
      true,
    );
  }

  const noticePanel = notice ? (
    <Panel style={{ padding: 16, backgroundColor: c.warmSurface }}>
      <Txt accessibilityLiveRegion="polite" style={{ lineHeight: 22 }}>
        {notice}
      </Txt>
    </Panel>
  ) : null;

  return (
    <View
      style={{
        flex: 1,
        minHeight: 0,
        maxWidth: 900,
        width: "100%",
        alignSelf: "center",
        paddingHorizontal: 20,
        paddingTop: 12,
      }}
    >
      <View style={{ flexShrink: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IconButton
            icon={ArrowLeft}
            onPress={() => router.push("/me")}
            label={bi("返回我的", "Back to My space")}
          />
          <Eyebrow>{bi("LISTEN ANYWHERE", "LISTEN ANYWHERE")}</Eyebrow>
        </View>
        <View style={{ gap: 6, marginBottom: 12 }}>
          <Txt
            accessibilityRole="header"
            style={{
              fontSize: 30,
              fontFamily: interfaceLocale === "en" ? fonts.serif : fonts.medium,
            }}
          >
            {bi("离线音频", "Offline audio")}
          </Txt>
          <Txt style={{ color: c.textMuted, lineHeight: 22 }}>
            {bi(
              "提前下载，随时安心聆听。中英文音频分别保存。",
              "Download ahead and listen wherever you are. English and Chinese audio are saved separately.",
            )}
          </Txt>
        </View>

        <OfflineAudioTabs
          selected={tab}
          canSelect={canSelect}
          onSelect={selectTab}
        />
        <OfflineDownloadProgressBar
          canSelect={canSelect}
          onSelect={selectTab}
        />
      </View>
      <View style={{ flex: 1, minHeight: 0, marginTop: 12 }}>
        {tab === "hymns" ? (
          <>
            {noticePanel && (
              <View style={{ marginBottom: 12 }}>{noticePanel}</View>
            )}
            <OfflineHymnsSection
              contentContainerStyle={{ paddingBottom: 48 }}
            />
          </>
        ) : (
          <OfflineBibleTab
            key={locale}
            books={books}
            locale={locale}
            chapterRequest={
              validChapterRequest && requestedBook
                ? { book: requestedBook, chapter: requestedChapter }
                : null
            }
            notice={noticePanel}
            preparing={preparing}
            choosingBook={choosingBook}
            busy={busy}
            onPrepare={(scope, label) => void prepareDownload(scope, label)}
            onChooseBook={openBookChooser}
            onPause={(keys) => void run(() => pause(keys))}
            onResume={(keys) => void run(() => resume(keys))}
            onDelete={(book, chapters) => {
              hasInteracted.current = true;
              setNotice(null);
              setDialogError(null);
              setDeleting({ book, chapters });
            }}
          />
        )}
      </View>
      <DownloadBookDialog
        visible={choosingBook}
        books={books}
        selectedBookId={selectedBookId}
        preparing={preparing}
        error={prepareError}
        onClose={closeBookChooser}
        onDismiss={bookChooserDismissed}
        onBook={(book) =>
          prepareDownload({ kind: "book", bookId: book.id }, title(book))
        }
        onRetry={async () => {
          const book = books.find((book) => book.id === selectedBookId);
          if (book)
            await prepareDownload(
              { kind: "book", bookId: book.id },
              title(book),
            );
        }}
      />
      <DownloadConfirmDialog
        candidate={candidate}
        busy={busy}
        error={dialogError}
        wifiOnly={wifiOnly}
        onWifiOnly={setWifiOnly}
        onClose={closeConfirmation}
        onConfirm={confirmDownload}
      />
      <DeleteBookAudioDialog
        bookName={deleting ? title(deleting.book) : null}
        english={locale === "en"}
        busy={busy}
        error={dialogError}
        onClose={closeDeletion}
        onConfirm={confirmDeletion}
      />
    </View>
  );
}
