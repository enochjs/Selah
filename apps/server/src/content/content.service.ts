import { HttpException, Inject, Injectable } from "@nestjs/common";
import { pageOf } from "../common/pagination.dto";
import { ContentRepository } from "../infrastructure/content.repository";
import { StateRepository } from "../infrastructure/state.repository";
import { ContentQuery } from "./content-query.dto";
import { HymnsService } from "../hymns/hymns.service";

@Injectable()
export class ContentService {
  private verseIndex?: ReturnType<ContentService["buildVerseRows"]>;
  private recordingIndex?: ReturnType<ContentService["buildRecordingRows"]>;
  private recordingsByKey?: Map<
    string,
    ReturnType<ContentService["buildRecordingRows"]>[number]
  >;
  private recordingCountByBook?: Map<string, number>;
  private verseKeys?: Set<string>;
  readonly startedAt = new Date().toISOString();
  constructor(
    @Inject(ContentRepository) private readonly content: ContentRepository,
    @Inject(StateRepository) private readonly store: StateRepository,
    @Inject(HymnsService) private readonly hymns: HymnsService,
  ) {}
  books() {
    return this.content.books.map((book) => ({
      id: book.id,
      en: book.en,
      zh: book.zh,
      testament: book.testament,
      chapters: book.chapters.length,
      verses: book.chapters.reduce((sum, c) => sum + c.length, 0),
      recordings: this.recordingCounts().get(book.id) ?? 0,
    }));
  }
  private recordingRows() {
    return (this.recordingIndex ??= this.buildRecordingRows());
  }
  private recordingCounts() {
    if (!this.recordingCountByBook) {
      const counts = new Map<string, number>();
      for (const row of this.recordingRows())
        counts.set(row.bookId, (counts.get(row.bookId) ?? 0) + 1);
      this.recordingCountByBook = counts;
    }
    return this.recordingCountByBook;
  }
  private recordingRow(key: string) {
    this.recordingsByKey ??= new Map(
      this.recordingRows().map((row) => [row.key, row]),
    );
    return this.recordingsByKey.get(key);
  }
  private buildRecordingRows() {
    const booksById = new Map(this.content.books.map((b) => [b.id, b]));
    return Object.entries(this.content.catalog).map(([key, recording]) => {
      const [bookId, chapter, locale] = key.split(":");
      const book = booksById.get(bookId);
      return {
        key,
        bookId,
        chapter: Number(chapter),
        locale,
        book: book?.en || bookId,
        bookZh: book?.zh || bookId,
        duration: recording.duration,
        timingQuality: recording.timingQuality,
        alignmentStatus: recording.alignmentStatus,
        missingVerses: recording.missingVerses ?? [],
        missingFragments: recording.missingFragments ?? [],
        verseFileCount: recording.verseFiles?.length ?? 0,
        items: recording.verseFiles?.length || recording.segments?.length || 0,
        reader: recording.reader || (locale === "zh" ? "合成朗读" : "—"),
      };
    });
  }
  private verseRows() {
    return (this.verseIndex ??= this.buildVerseRows());
  }
  private verseKeySet() {
    return (this.verseKeys ??= new Set(this.verseRows().map((r) => r.key)));
  }
  private buildVerseRows() {
    return this.content.books.flatMap((book) =>
      book.chapters.flatMap((chapter, index) =>
        chapter.map((verse) => ({
          ...verse,
          key: `${book.id}:${index + 1}:${verse.number}`,
          bookId: book.id,
          book: book.en,
          bookZh: book.zh,
          testament: book.testament,
          chapter: index + 1,
        })),
      ),
    );
  }
  private validate(query: ContentQuery) {
    const book = query.book
      ? this.content.books.find((b) => b.id === query.book)
      : undefined;
    if (query.book && !book) throw new HttpException("书卷不存在", 400);
    if (query.chapter && book && query.chapter > book.chapters.length)
      throw new HttpException("章节无效", 400);
  }
  async overview() {
    const state = this.store.get(),
      books = this.books(),
      recordings = this.recordingRows();
    return {
      counts: {
        books: books.length,
        chapters: books.reduce((n, b) => n + b.chapters, 0),
        verses: books.reduce((n, b) => n + b.verses, 0),
        recordings: recordings.length,
        aligned: recordings.filter((r) => r.alignmentStatus === "aligned")
          .length,
        partial: recordings.filter((r) => r.alignmentStatus === "partial")
          .length,
        pending: recordings.filter((r) => r.alignmentStatus === "pending")
          .length,
        review: recordings.filter(
          (r) => r.alignmentStatus === "review-required",
        ).length,
        verseFileRecordings: recordings.filter((r) => r.verseFileCount > 0)
          .length,
        missingVerseCount: recordings.reduce(
          (sum, r) => sum + r.missingVerses.length,
          0,
        ),
        missingFragmentCount: recordings.reduce(
          (sum, r) => sum + r.missingFragments.length,
          0,
        ),
        chapterOnly: recordings.filter((r) => r.verseFileCount === 0).length,
        dictionary: Object.keys(state.dictionary).length,
        flagged: Object.values(state.reviews).filter(
          (r) => r.status === "flagged",
        ).length,
        reviewed: Object.values(state.reviews).filter(
          (r) => r.status === "approved",
        ).length,
      },
      books,
      hymns: await this.hymns.summary(),
      manifest: this.content.manifest,
      recent: state.audit.slice(0, 5),
      startedAt: this.startedAt,
      dictionaryDirty: state.revision !== state.publishedRevision,
    };
  }
  scripture(query: ContentQuery) {
    this.validate(query);
    const state = this.store.get(),
      q = query.q.trim().toLowerCase().replace(/\s/g, "");
    const rows = this.verseRows().filter(
      (r) =>
        (!query.book || r.bookId === query.book) &&
        (!query.chapter || r.chapter === query.chapter) &&
        (!query.testament || r.testament === query.testament) &&
        (!query.status ||
          (state.reviews[r.key]?.status || "pending") === query.status) &&
        (!q ||
          `${r.en} ${r.zh} ${r.book} ${r.chapter}:${r.number} ${r.bookZh} ${r.chapter}:${r.number}`
            .toLowerCase()
            .replace(/\s/g, "")
            .includes(q)),
    );
    return pageOf(
      rows.map((r) => ({ ...r, review: state.reviews[r.key] || null })),
      query,
    );
  }
  recordings(query: ContentQuery) {
    this.validate(query);
    const state = this.store.get(),
      q = query.q.trim().toLowerCase();
    return pageOf(
      this.recordingRows()
        .filter(
          (r) =>
            (!query.book || r.bookId === query.book) &&
            (!query.chapter || r.chapter === query.chapter) &&
            (!query.locale || r.locale === query.locale) &&
            (!query.quality || r.timingQuality === query.quality) &&
            (!q ||
              `${r.book} ${r.bookZh} ${r.chapter} ${r.reader}`
                .toLowerCase()
                .includes(q)),
        )
        .map((r) => ({ ...r, review: state.reviews[r.key] || null })),
      query,
    );
  }
  recording(key: string) {
    const recording = this.content.catalog[key];
    const row = this.recordingRow(key);
    if (!recording || !row) throw new HttpException("音频记录不存在", 404);
    const verses =
      this.content.books.find((b) => b.id === row.bookId)?.chapters[
        row.chapter - 1
      ] || [];
    const items =
      recording.verseFiles?.map((v) => ({
        verse: v.verse,
        path: v.path,
        start: 0,
        end: v.duration,
        duration: v.duration,
        coveredVerses: v.coveredVerses,
      })) ||
      recording.segments?.map(([verse, start, end]) => ({
        verse,
        path: recording.path,
        start,
        end,
        duration: end - start,
      })) ||
      [];
    return {
      ...row,
      source: recording.sourceUrl || null,
      review: this.store.get().reviews[key] || null,
      items: items.map((item) => ({
        ...item,
        text:
          verses.find((v) => v.number === item.verse)?.[
            row.locale === "zh" ? "zh" : "en"
          ] || "",
      })),
    };
  }
  validReviewKey(key: string) {
    return (
      Object.hasOwn(this.content.catalog, key) || this.verseKeySet().has(key)
    );
  }
  bookLabel(id: string) {
    return this.content.books.find((b) => b.id === id)?.zh || id;
  }
}
