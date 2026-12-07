// Saves a file from the browser, including on iPhone and iPad.
//
// Why this exists: iOS Safari ignores the "download" attribute on data: links and
// frees blob links too soon, so a plain <a download> click does nothing there.
// On iOS we open the system share sheet (Save Image, Save to Files). If the sheet
// can't open, we show a small panel with the picture and a fresh button to tap.

export function isIOS(): boolean {
  const ua = navigator.userAgent || "";
  // iPadOS 13+ reports itself as a Mac; it is the only "Mac" with a touch screen.
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Base64 (no data: prefix) to a Blob. Runs at once, so a tap's permission to share is not lost. */
export function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function clickDownload(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function saveBlob(blob: Blob, name: string): Promise<void> {
  const type = blob.type || "application/octet-stream";

  if (isIOS()) {
    let file: File | null = null;
    try {
      file = new File([blob], name, { type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return;
      }
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return; // the person closed the sheet
    }
    showSavePanel(blob, name, file);
    return;
  }

  const url = URL.createObjectURL(blob);
  clickDownload(url, name);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Last resort on iOS: the picture on screen (touch and hold to save) plus Share and Download buttons. */
function showSavePanel(blob: Blob, name: string, file: File | null): void {
  const url = URL.createObjectURL(blob);
  const close = () => {
    wrap.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const wrap = document.createElement("div");
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-label", "Save " + name);
  Object.assign(wrap.style, {
    position: "fixed", inset: "0", zIndex: "2147483647", background: "rgba(0,0,0,.88)", color: "#fff",
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px",
    padding: "20px", font: "16px/1.4 -apple-system, system-ui, sans-serif", textAlign: "center",
  } as Partial<CSSStyleDeclaration>);

  const isImage = blob.type.startsWith("image/");
  if (isImage) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = name;
    Object.assign(img.style, { maxWidth: "100%", maxHeight: "58vh", objectFit: "contain", borderRadius: "8px" } as Partial<CSSStyleDeclaration>);
    wrap.appendChild(img);
  }
  const hint = document.createElement("div");
  hint.textContent = isImage ? "Touch and hold the picture, then choose Save to Photos. Or use a button below." : "Your file is ready.";
  wrap.appendChild(hint);

  const row = document.createElement("div");
  Object.assign(row.style, { display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" } as Partial<CSSStyleDeclaration>);
  const btn = (label: string, primary: boolean) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    Object.assign(b.style, {
      padding: "12px 20px", borderRadius: "10px", border: primary ? "0" : "1px solid rgba(255,255,255,.4)",
      background: primary ? "#fff" : "transparent", color: primary ? "#000" : "#fff", font: "inherit", fontWeight: "600",
    } as Partial<CSSStyleDeclaration>);
    return b;
  };

  if (file && typeof navigator.share === "function") {
    const share = btn("Share / Save", true);
    share.onclick = () => {
      navigator.share({ files: [file], title: name }).catch(() => {});
    };
    row.appendChild(share);
  }
  const dl = btn("Download", !file);
  dl.onclick = () => clickDownload(url, name);
  row.appendChild(dl);
  const done = btn("Close", false);
  done.onclick = close;
  row.appendChild(done);
  wrap.appendChild(row);
  document.body.appendChild(wrap);
}
