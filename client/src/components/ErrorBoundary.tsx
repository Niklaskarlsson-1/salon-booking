import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Byts när man navigerar, så att felet nollställs på nästa sida. */
  resetKey: string;
}

/** Fångar fel i en sida så att resten av appen (menyn) fortsätter fungera. */
export class ErrorBoundary extends Component<Props, { error: Error | null; key: string }> {
  state = { error: null as Error | null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: { error: Error | null; key: string }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="page narrow center">
          <h1>Något gick fel</h1>
          <p className="muted">Sidan kunde inte visas. Försök ladda om.</p>
          <button className="button primary" onClick={() => window.location.reload()}>
            Ladda om
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}
