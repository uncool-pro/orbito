import { Component } from 'react';
import type { ReactNode } from 'react';

type Props = {
  name: string;
  children: ReactNode;
  /** When it changes (the address, for the whole app), a crash shown here is cleared and the part is drawn again. */
  resetKey?: string;
};
type State = { error: Error | null; resetKey?: string };

/** Keeps one broken part from taking everything down: it shows the error where the part would be, the rest keeps working. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  /** Another key (the person went somewhere else) clears the crash; the same key keeps it. */
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error: Error) {
    console.error(`[orbito] "${this.props.name}" crashed`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="pd-crash">
        <b>{this.props.name}</b>
        <pre>{this.state.error.message}</pre>
      </div>
    );
  }
}
