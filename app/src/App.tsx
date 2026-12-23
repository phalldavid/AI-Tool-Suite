import { Suspense, lazy, useEffect } from "react";
import { getState, setState, useApp } from "./store";
import { importResult, openReview, useEditFileAs, useFile } from "./actions";
import { hoveredSlot } from "./lib/pasteTarget";
import { Header, KeyBanner } from "./ui/Header";
import { Customise } from "./ui/Customise";
import { SettingsSheet } from "./ui/SettingsSheet";
import { ReviewSheet } from "./ui/ReviewSheet";
import { BatchSheet } from "./ui/BatchSheet";
import { HandoffSheet } from "./ui/HandoffSheet";
import { Palette } from "./ui/Palette";
import { Toasts } from "./ui/Toasts";
import { RenderScreen } from "./screens/Render";
import { EditScreen } from "./screens/Edit";
import { HistoryScreen } from "./screens/History";
const SunScreen = lazy(() => import("./screens/Sun").then((m) => ({ default: m.SunScreen })));
const AdvancedScreen = lazy(() => import("./screens/Advanced").then((m) => ({ default: m.AdvancedScreen })));
import { useAdvancedTab } from "./lib/advanced";
import { LibrarySheet } from "./ui/LibrarySheet";
import { EnvPicturesSheet } from "./ui/EnvPicturesSheet";
import { DynamicSheet } from "./ui/DynamicSheet";
import { Tour, useFirstStart } from "./ui/Tour";
import { usePrefs } from "./prefs";
import { setLanguage } from "./lib/i18n";
import { warmThumbs } from "./lib/thumbs";

function typing(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable));
}

export function App() {
  const advanced = useAdvancedTab();
  const picked = useApp((s) => s.tab);
  // The Advanced tab only shows while it is switched on; otherwise fall back to Render.
  const tab = picked === "advanced" && !advanced ? "render" : picked;
  const lang = usePrefs().lang;
  useEffect(() => setLanguage(lang), [lang]);
  useFirstStart();
  // History thumbnails are made once, in the background, so the History tab opens without a wait.
  const ready = useApp((s) => s.ready);
  useEffect(() => {
    if (ready) warmThumbs(getState().history);
  }, [ready]);
  const dragging = useApp((s) => s.dragging);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setState({ dialog: getState().dialog === "palette" ? null : "palette" });
        return;
      }
      if (e.key === "Escape" && getState().customiseOpen) {
        setState({ customiseOpen: false });
        return;
      }
      if (mod || e.altKey || typing(e.target) || getState().batchOpen || getState().dialog || getState().review || getState().handoff || getState().libOpen || getState().dynOpen) return;
      const k = e.key.toLowerCase();
      // R opens Review: nothing is spent without the confirm step (audit M-04).
      if (k === "r" && getState().tab === "render") {
        e.preventDefault();
        void openReview();
      } else if (k === "1") setState({ tab: "render" });
      else if (k === "2") setState({ tab: "edit" });
      else if (k === "3") setState({ tab: "history" });
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e.target) || getState().tab === "advanced" || getState().batchOpen) return; // the canvas and batch boards handle their own paste
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f) return;
      e.preventDefault();
      const slot = hoveredSlot();
      if (getState().handoff) void importResult(f);
      else if (getState().tab === "edit" && slot) void useEditFileAs(f, "Pasted image", slot);
      else {
        if (getState().tab !== "render" && getState().tab !== "edit") setState({ tab: "render" });
        void useFile(f, "Pasted image");
      }
    };
    const onDragOver = (e: DragEvent) => {
      if ([...(e.dataTransfer?.types ?? [])].includes("Files")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (getState().tab === "advanced" || getState().batchOpen) return; // the canvas and batch boards handle their own drop
      const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f) return;
      e.preventDefault();
      if (getState().handoff) void importResult(f);
      else void useFile(f);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("paste", onPaste);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDrop);
    };
  }, []);

  return (
    <div className={`shell${dragging ? " dragging" : ""}`}>
      <div className="bg" aria-hidden="true">
        <div className="blob b1" />
        <div className="blob b2" />
        <div className="blob b3" />
      </div>
      <Header />
      <KeyBanner />
      <Suspense fallback={null}>
        {tab === "advanced" ? <AdvancedScreen /> : tab === "render" ? <RenderScreen /> : tab === "edit" ? <EditScreen /> : tab === "history" ? <HistoryScreen /> : <SunScreen />}
      </Suspense>
      <Customise />
      <SettingsSheet />
      <ReviewSheet />
      <BatchSheet />
      <HandoffSheet />
      <Palette />
      <LibrarySheet />
      <EnvPicturesSheet />
      <DynamicSheet />
      <Tour />
      <Toasts />
    </div>
  );
}
