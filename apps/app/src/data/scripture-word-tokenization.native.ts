import { requireOptionalNativeModule } from "expo";
import { tokenizeWords } from "../domain/word-tokenization";

const wordSegmentation = requireOptionalNativeModule<{
  segment: (text: string, language: string) => string[];
}>("SelahWordSegmentation");

type WordTokens = ReturnType<typeof tokenizeWords>;
const maxTokenCacheEntries = 2000;
const tokenCache = new Map<string, WordTokens>();

export function tokenizeScriptureWords(
  text: string,
  language: string,
): WordTokens {
  const key = `${language}\0${text}`;
  const cached = tokenCache.get(key);
  if (cached) return cached;
  const tokens = tokenizeWords(
    text,
    language,
    wordSegmentation
      ? (value, tag) => wordSegmentation.segment(value, tag)
      : undefined,
  );
  if (tokenCache.size >= maxTokenCacheEntries) tokenCache.clear();
  tokenCache.set(key, tokens);
  return tokens;
}
