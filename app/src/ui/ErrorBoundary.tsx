import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}
interface State {
  failed: boolean;
}

/** Catches a crash in any screen and shows a way out instead of a blank page. History and settings live in browser storage and are not touched. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("David Render Studio crashed:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 440, margin: "18vh auto", padding: "0 20px", textAlign: "center", color: "var(--text)" }}>
        <h1 style={{ fontSize: 22 }}>Something went wrong</h1>
        <p style={{ color: "var(--muted)", lineHeight: 1.5 }}>Your history, presets and settings are saved on this device and are not lost. Reload to carry on.</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
