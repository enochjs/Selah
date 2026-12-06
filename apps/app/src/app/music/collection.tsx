import { useLocalSearchParams } from "expo-router";
import { MusicCollectionScreen } from "../../features/audio/MusicCollectionScreen";

export default function Collection() {
  const { kind, id, focusId } = useLocalSearchParams<{
    kind?: string;
    id?: string;
    focusId?: string;
  }>();
  return (
    <MusicCollectionScreen
      key={`${kind}:${id}`}
      kind={kind}
      id={id}
      focusId={focusId}
    />
  );
}
