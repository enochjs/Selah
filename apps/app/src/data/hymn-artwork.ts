import type { ImageSourcePropType } from "react-native";
import fellowship from "../../assets/playlist-covers/blessings-and-fellowship.jpg";
import salvation from "../../assets/playlist-covers/cross-and-salvation.jpg";
import gratitude from "../../assets/playlist-covers/grace-and-gratitude.jpg";
import hope from "../../assets/playlist-covers/peace-and-hope.jpg";
import praise from "../../assets/playlist-covers/praise-and-worship.jpg";
import prayer from "../../assets/playlist-covers/quiet-prayer.jpg";
import recordings from "../../assets/playlist-covers/special-recordings.jpg";
import discipleship from "../../assets/playlist-covers/surrender-and-discipleship.jpg";
import { dailyVerseArtworkAssets } from "./daily-verse-artwork-assets";
import assignments from "./hymn-cover-assignments.json";

const artworkById = new Map<string, ImageSourcePropType>([
  ...dailyVerseArtworkAssets.map(({ id, image }) => [id, image] as const),
  ["blessings-and-fellowship", fellowship],
  ["cross-and-salvation", salvation],
  ["grace-and-gratitude", gratitude],
  ["peace-and-hope", hope],
  ["praise-and-worship", praise],
  ["quiet-prayer", prayer],
  ["special-recordings", recordings],
  ["surrender-and-discipleship", discipleship],
]);

const coverByHymnId = new Map(Object.entries(assignments));

export function hymnArtwork(hymnId: string): ImageSourcePropType | undefined {
  const artworkId = coverByHymnId.get(hymnId);
  return artworkId === undefined ? undefined : artworkById.get(artworkId);
}
