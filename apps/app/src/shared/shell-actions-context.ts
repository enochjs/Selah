import { createContext } from "react";

export const ShellActionsContext = createContext<{
  openBookmarks: () => void;
  dialogOpen: boolean;
  setHomeScriptureControlsActive?: (active: boolean) => void;
}>({
  openBookmarks: () => {},
  dialogOpen: false,
});
