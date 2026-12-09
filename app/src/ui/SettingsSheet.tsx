import { useState } from "react";
import { getState, setState, useApp } from "../store";
import { checkKey, importFromV1, updateSettings } from "../actions";
import { BROWSER_SITES } from "../core/settings";
import type { Settings } from "../core/settings";
import { KIE_MODELS, priceText, findKieModel } from "../core/providers/kie-models";
import type { KieResolution } from "../core/providers/kie-models";
import { KIE_KEY_PAGE } from "../core/providers/kie";
import { backendStatus } from "../lib/status";
import { Sheet } from "./Sheet";
import { Icon } from "./Icon";
import { setDev, unlockDev, useDev } from "../lib/dev";
import { feel, setFeel, useFeel } from "../lib/feel";
import { setAdvancedSwitch, setRunCap, useAdvancedSwitch, useRunCap } from "../lib/advanced";
import { S } from "../screens/advanced/strings";
import { startTour } from "./Tour";
import { setPrefs, usePrefs } from "../prefs";
import { HELP_VIDEOS } from "../lib/help";
import { toast } from "../toasts";
import { useViewport } from "../layout";
import { CustomiseBody } from "./Customise";
import { FINISHING, setSlang, slangLines, useSlang } from "../lib/slang";
import { STATUS_WORDS } from "./loader/engine";

/** How long the loader's specks take to gather into the orb once the image arrives. */
function LoaderGatherSlider() {
  const p = usePrefs();
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ flex: "0 0 auto" }}>Orb gather time</span>
      <input type="range" min={2} max={8} step={0.5} value={p.loaderGather} onChange={(e) => setPrefs({ loaderGather: Number(e.target.value) })} style={{ flex: 1 }} aria-label="Orb gather time in seconds" />
      <span className="num" style={{ minWidth: 44, textAlign: "right" }}>{p.loaderGather.toFixed(1)} s</span>
    </label>
  );
}

/** Developer: your own status lines for the loader, one per line. */
function SlangEditor() {
  const sl = useSlang();
  const [text, setText] = useState(() => sl.mine.join("\n"));
  const [open, setOpen] = useState(false);
  const save = () => setSlang({ mine: text.split("\n") });
  const dirty = text.split("\n").map((x) => x.trim()).filter(Boolean).join("\n") !== sl.mine.join("\n");
  return (
    <div className="field" style={{ gap: 8 }}>
      <label htmlFor="slang" style={{ fontWeight: 600 }}>Loader status lines</label>
      <small style={{ color: "var(--muted)" }}>Your own lines, one per line. They rotate with the built-in ones while a render runs, shown exactly as typed.</small>
      <textarea id="slang" className="input" rows={5} value={text} placeholder={"jol team ort?\ntmr jos site"} onChange={(e) => setText(e.target.value)} onBlur={save} data-no-translate />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="btn primary" disabled={!dirty} onClick={() => { save(); toast("Status lines saved", "ok"); }}>Save lines</button>
        <label className="tour-never" style={{ margin: 0 }}>
          <input type="checkbox" checked={sl.hideBuiltIn} disabled={!sl.mine.length} onChange={(e) => setSlang({ hideBuiltIn: e.target.checked })} style={{ accentColor: "var(--accent)" }} />
          Only use my lines
        </label>
        <button type="button" className="linkish" style={{ marginLeft: "auto" }} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide" : "See"} the {STATUS_WORDS.length} built-in lines
        </button>
      </div>
      {open ? (
        <ul className="slang-list" data-no-translate>
          {STATUS_WORDS.map((w) => <li key={w}>{w}</li>)}
        </ul>
      ) : null}
      <small style={{ color: "var(--muted)" }}>In rotation now: {slangLines(sl).length} lines. While the result appears: “{FINISHING}”.</small>
    </div>
  );
}

/** Developer: shows the Advanced tab (node canvas). Prompts only for now. */
function AdvancedSwitch() {
  const on = useAdvancedSwitch();
  return (
    <label className="tour-never" style={{ margin: 0 }}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setAdvancedSwitch(e.target.checked);
          if (!e.target.checked && getState().tab === "advanced") setState({ tab: "render" });
        }}
        style={{ accentColor: "var(--accent)" }}
      />
      {S.switchLabel}
    </label>
  );
}

/** Developer: the most renders one press of Render on the Advanced tab may make. */
function RunCapField() {
  const cap = useRunCap();
  return (
    <label className="field" style={{ gap: 6 }}>
      <span style={{ fontWeight: 600 }}>{S.capLabel}</span>
      <input className="input num" type="number" min={1} max={100} value={cap} onChange={(e) => setRunCap(Number(e.target.value))} style={{ width: 110 }} />
      <small style={{ color: "var(--muted)" }}>{S.capHint}</small>
    </label>
  );
}

/** Haptics and sound: how the app answers a press, a success or an error. */
function FeelSection() {
  const f = useFeel();
  return (
    <section className="step">
      <h2 style={{ fontSize: 16 }}>Feel</h2>
      <label className="fontopt" style={{ cursor: "pointer" }}>
        <input type="checkbox" checked={f.haptics} onChange={(e) => { setFeel({ haptics: e.target.checked }); if (e.target.checked) feel("success"); }} style={{ accentColor: "var(--accent)" }} />
        <span style={{ flex: 1, textAlign: "left" }}>Vibration on phones: a light tick for presses, successes and errors</span>
      </label>
      <label className="fontopt" style={{ cursor: "pointer" }}>
        <input type="checkbox" checked={f.sound} onChange={(e) => { setFeel({ sound: e.target.checked }); if (e.target.checked) window.setTimeout(() => feel("success"), 0); }} style={{ accentColor: "var(--accent)" }} />
        <span style={{ flex: 1, textAlign: "left" }}>Soft sounds for switches, successes, errors and finished renders</span>
      </label>
    </section>
  );
}

function DeveloperSection() {
  const dev = useDev();
  const [word, setWord] = useState("");
  return (
    <section className="step">
      <h2 style={{ fontSize: 16 }}>Developer</h2>
      {dev ? (
        <>
          <p className="note" style={{ margin: 0 }}>Developer mode is on: "Pictures" appears in Browse all for looks and environments, to make card pictures from contact sheets. Test mode appears in the model list and How renders are made.</p>
          <AdvancedSwitch />
          <RunCapField />
          <LoaderGatherSlider />
          <SlangEditor />
          <div>
            <button type="button" className="btn ghost" onClick={() => { setDev(false); if (getState().settings.testMode) void updateSettings({ testMode: false }); }}>Turn off developer mode</button>
          </div>
        </>
      ) : (
        <form
          style={{ display: "flex", gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (unlockDev(word)) {
              setWord("");
              toast("Developer mode on", "ok");
            } else toast("That keyword isn't right.", "warn");
          }}
        >
          <input className="input" type="password" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} placeholder="Keyword" aria-label="Developer keyword" style={{ flex: 1 }} />
          <button type="submit" className="btn" disabled={!word.trim()}>Unlock</button>
        </form>
      )}
    </section>
  );
}

const BACKENDS: { id: Settings["backend"] | "test"; label: string; sub: string; wip?: boolean }[] = [
  { id: "browser", label: "Prompt Copy · free", sub: "Get the prompt and render in Gemini, ChatGPT or Flow with your own login. No key." },
  { id: "kie", label: "Kie.ai key", sub: "Nano Banana, GPT Image, Seedream. Paid per image." },
  { id: "gemini", label: "Gemini API key", sub: "Google AI Studio key, billed by Google." },
  // On hold: shown greyed out with an "In development" tape until the ComfyUI path is finished.
  { id: "comfyui", label: "ComfyUI (local)", sub: "Your own PC and models.", wip: true },
  { id: "test", label: "Test mode", sub: "Sample images. Nothing is sent or spent." },
];

export function SettingsSheet() {
  const open = useApp((s) => s.dialog === "settings");
  const s = useApp((x) => x.settings);
  const check = useApp((x) => x.keyCheck);
  const [show, setShow] = useState(false);
  const close = () => setState({ dialog: null });
  const current = s.testMode ? "test" : s.backend;
  const dev = useDev();
  const st = backendStatus(s, check);
  const model = findKieModel(s.kieModel);
  const phone = useViewport().phone;
  const [pane, setPane] = useState<"mode" | "custom" | "help">("mode");
  /** Phones show one of three panes; desktop shows everything (Customise has its own popover). */
  const on = (x: "mode" | "custom" | "help") => (phone ? pane === x : x !== "custom");
  const pick = (id: string) => {
    if (id === "test") void updateSettings({ testMode: true });
    else void updateSettings({ testMode: false, backend: id as Settings["backend"] });
  };
  return (
    <Sheet open={open} onClose={close} title="Settings" labelledBy="settings-title">
      {phone ? (
        <div className="set-tabs">
          <div className="tabs3" role="tablist" aria-label="Settings">
            {([["mode", "Mode"], ["custom", "Customize"], ["help", "Help"]] as const).map(([id, l]) => (
              <button key={id} type="button" role="tab" aria-selected={pane === id} aria-checked={pane === id} onClick={() => setPane(id)}>
                {l}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="sheet-body thin" key={phone ? pane : "all"}>
        {on("custom") ? <CustomiseBody phone /> : null}
        {on("mode") ? <>
        <section className="step">
          <div className="step-head">
            <h2>How renders are made</h2>
            <span className={`status ${st.tone}`} style={{ marginLeft: "auto", cursor: "default" }}>
              <span className="dot" />
              {st.label}
            </span>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {BACKENDS.filter((b) => b.id !== "test" || dev || s.testMode).map((b) => (
              <button
                key={b.id}
                type="button"
                className={`fontopt${b.wip ? " wip" : ""}`}
                role="radio"
                aria-checked={current === b.id}
                aria-disabled={b.wip && current !== b.id ? true : undefined}
                disabled={b.wip && current !== b.id}
                title={b.wip ? "In development. Coming soon." : undefined}
                onClick={() => pick(b.id)}
                style={{ alignItems: "flex-start", flexDirection: "column", gap: 2 }}
              >
                <b style={{ color: "var(--text)" }}>{b.label}</b>
                <small style={{ color: "var(--muted)" }}>{b.sub}</small>
                {b.wip ? <span className="wip-tape" aria-hidden="true">In development</span> : null}
              </button>
            ))}
          </div>
        </section>

        {current === "browser" ? (
          <section className="step">
            <h2 style={{ fontSize: 16 }}>Which site</h2>
            <div className="tabs3" role="radiogroup" aria-label="Site">
              {BROWSER_SITES.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={s.browserSite === x.id} onClick={() => void updateSettings({ browserSite: x.id })}>
                  {x.label}
                </button>
              ))}
            </div>
            <p className="note">After Review, you copy the view and prompt into {BROWSER_SITES.find((x) => x.id === s.browserSite)?.label}, then paste the result back here with Ctrl V. It's saved to History with its prompt.</p>
          </section>
        ) : null}

        {current === "kie" ? (
          <section className="step">
            <div className="field">
              <label htmlFor="kie-key">Kie.ai API key</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input id="kie-key" className="input" type={show ? "text" : "password"} autoComplete="off" spellCheck={false} value={s.kieKey} onChange={(e) => void updateSettings({ kieKey: e.target.value })} placeholder="Paste your key" />
                <button type="button" className="btn" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
                <button type="button" className="btn primary" onClick={() => void checkKey()}>Test</button>
              </div>
              <small style={{ color: "var(--muted)" }}>
                Kept in this browser only, as plain text. Do not save it on a shared or office PC. <a href={KIE_KEY_PAGE} target="_blank" rel="noreferrer">Get a key</a>. Images you render are uploaded to Kie.ai.
              </small>
            </div>
            <div className="field">
              <label htmlFor="kie-model">Model</label>
              <select id="kie-model" className="input" value={s.kieModel} onChange={(e) => void updateSettings({ kieModel: e.target.value })}>
                {KIE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {priceText(m, s.kieResolution)} · {m.note}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid2">
              <div className="field">
                <span className="label">Resolution</span>
                <div className="tabs3" role="radiogroup" aria-label="Resolution">
                  {(["1K", "2K", "4K"] as KieResolution[]).map((r) => (
                    <button key={r} type="button" role="radio" aria-checked={s.kieResolution === r} disabled={!model.resolutions.includes(r)} onClick={() => void updateSettings({ kieResolution: r })}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="label">Images per render</span>
                <div className="tabs2" style={{ gridTemplateColumns: "repeat(4, minmax(0,1fr))" }} role="radiogroup" aria-label="Images per render">
                  {[1, 2, 3, 4].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={s.imageCount === n} onClick={() => void updateSettings({ imageCount: n })}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {current === "gemini" ? (
          <section className="step">
            <div className="field">
              <label htmlFor="gem-key">Gemini API key</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input id="gem-key" className="input" type={show ? "text" : "password"} autoComplete="off" spellCheck={false} value={s.geminiKey} onChange={(e) => void updateSettings({ geminiKey: e.target.value })} placeholder="Paste your key" />
                <button type="button" className="btn" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
                <button type="button" className="btn primary" onClick={() => void checkKey()}>Test</button>
              </div>
              <small style={{ color: "var(--muted)" }}>
                From <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>. Kept in this browser only, as plain text. Do not save it on a shared or office PC. Image generation is billed to the key's Google account. Nano Banana 3 (gemini-nano-banana-3) needs a paid key.
              </small>
            </div>
            <div className="field">
              <label htmlFor="gem-model">Model</label>
              <input id="gem-model" className="input" value={s.geminiModel} onChange={(e) => void updateSettings({ geminiModel: e.target.value })} />
            </div>
          </section>
        ) : null}

        {current === "comfyui" ? (
          <section className="step">
            <div className="field">
              <label htmlFor="comfy-url">ComfyUI address</label>
              <input id="comfy-url" className="input" value={s.comfyUrl} onChange={(e) => void updateSettings({ comfyUrl: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="comfy-wf">Workflow (API JSON) with {"{{PROMPT}}"} and {"{{IMAGE_1}}"}</label>
              <textarea id="comfy-wf" className="input mono" rows={5} value={s.comfyWorkflow} onChange={(e) => void updateSettings({ comfyWorkflow: e.target.value })} />
            </div>
          </section>
        ) : null}

        <section className="step">
          <h2 style={{ fontSize: 16 }}>Look</h2>
          <div className="tabs2" role="radiogroup" aria-label="Look">
            <button type="button" role="radio" aria-checked={s.look === "photo"} onClick={() => void updateSettings({ look: "photo" })}>Photo</button>
            <button type="button" role="radio" aria-checked={s.look === "cgi"} onClick={() => void updateSettings({ look: "cgi" })}>3D render</button>
          </div>
          <label className="fontopt" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={s.materialLock} onChange={(e) => void updateSettings({ materialLock: e.target.checked })} style={{ accentColor: "var(--accent)" }} />
            <span style={{ flex: 1, textAlign: "left" }}>Material lock: keep every material exactly as modelled</span>
          </label>
          <label className="fontopt" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={s.boundaryLock} onChange={(e) => void updateSettings({ boundaryLock: e.target.checked })} style={{ accentColor: "var(--accent)" }} />
            <span style={{ flex: 1, textAlign: "left" }}>Boundary lock: improve realism only inside each material's own area</span>
          </label>
          <label className="fontopt" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={s.modelTuning !== false} onChange={(e) => void updateSettings({ modelTuning: e.target.checked })} style={{ accentColor: "var(--accent)" }} />
            <span style={{ flex: 1, textAlign: "left" }}>Model tuning: add each tested model's fixes to the prompt (Kie only)</span>
          </label>
          <div className="field">
            <label htmlFor="avoid">Avoid (added to every render)</label>
            <textarea id="avoid" className="input" rows={2} value={s.avoid} onChange={(e) => void updateSettings({ avoid: e.target.value })} />
          </div>
        </section>

        <FeelSection />

        <section className="step">
          <h2 style={{ fontSize: 16 }}>Moving from v1</h2>
          <p className="note" style={{ margin: 0 }}>Copies your presets, favourites and projects from the old version in this browser. v1 is not changed.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={() => void importFromV1(false)}>
              <Icon name="download" /> Import from v1
            </button>
            <button type="button" className="btn ghost" onClick={() => void importFromV1(true)}>Import with keys</button>
            <a className="btn ghost" href={getState().host.kind === "sketchup" ? "#" : "v1/"} target="_blank" rel="noopener" style={{ textDecoration: "none" }}>
              <Icon name="external" /> Open the old version
            </a>
          </div>
        </section>

        </> : null}
        {on("help") ? <section className="step">
          <h2 style={{ fontSize: 16 }}>Help</h2>
          <div>
            <button type="button" className="btn" onClick={() => startTour(true)}>
              <Icon name="info" /> Show the tutorial again
            </button>
          </div>
          <span className="lbl">Video tutorials on YouTube</span>
          <div className="helpvids">
            {HELP_VIDEOS.map((v) => (
              <a key={v.label} className="helpvid" href={v.url} target="_blank" rel="noopener">
                <span className="yt" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M9 7.5v9l7.5-4.5z" /></svg></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{v.label}</b>
                  <small>{v.sub}</small>
                </span>
                <Icon name="external" size={14} />
              </a>
            ))}
          </div>
        </section> : null}

        {on("mode") ? <DeveloperSection /> : null}
      </div>
      <div className="sheet-foot">
        <small style={{ color: "var(--muted)" }}>v{getState().host.kind === "sketchup" ? "2 · SketchUp" : "2 beta"} · settings saved automatically</small>
        <div className="end">
          <button type="button" className="btn primary" onClick={close}>Done</button>
        </div>
      </div>
    </Sheet>
  );
}
