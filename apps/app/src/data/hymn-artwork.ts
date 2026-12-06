import type { ImageSourcePropType } from "react-native";
import clearPath from "../../assets/hymn-artwork/clear-path.jpg";
import gentleBloom from "../../assets/hymn-artwork/gentle-bloom.jpg";
import goldenWheat from "../../assets/hymn-artwork/golden-wheat.jpg";
import meadowBreeze from "../../assets/hymn-artwork/meadow-breeze.jpg";
import morningLight from "../../assets/hymn-artwork/morning-light.jpg";
import morningStar from "../../assets/hymn-artwork/morning-star.jpg";
import mountainHope from "../../assets/hymn-artwork/mountain-hope.jpg";
import olivePeace from "../../assets/hymn-artwork/olive-peace.jpg";
import springSprout from "../../assets/hymn-artwork/spring-sprout.jpg";
import stillWaters from "../../assets/hymn-artwork/still-waters.jpg";
import sunrisePraise from "../../assets/hymn-artwork/sunrise-praise.jpg";
import warmGrace from "../../assets/hymn-artwork/warm-grace.jpg";
import assignments from "./hymn-cover-assignments.json";

export const hymnArtworkById: ReadonlyMap<string, ImageSourcePropType> =
  new Map<string, ImageSourcePropType>([
    ["morning-star", morningStar],
    ["sunrise-praise", sunrisePraise],
    ["spring-sprout", springSprout],
    ["still-waters", stillWaters],
    ["golden-wheat", goldenWheat],
    ["olive-peace", olivePeace],
    ["morning-light", morningLight],
    ["mountain-hope", mountainHope],
    ["meadow-breeze", meadowBreeze],
    ["warm-grace", warmGrace],
    ["clear-path", clearPath],
    ["gentle-bloom", gentleBloom],
  ]);

const coverByHymnId = new Map(Object.entries(assignments));

export function hymnArtwork(hymnId: string): ImageSourcePropType | undefined {
  const artworkId = coverByHymnId.get(hymnId);
  return artworkId === undefined ? undefined : hymnArtworkById.get(artworkId);
}
