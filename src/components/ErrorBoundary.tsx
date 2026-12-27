import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  compact?: boolean;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'An unexpected error occurred while loading the store.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) readable = parsed.error;
    } catch {
      if (error.message && error.message.length < 220) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  private handleHome = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  public render() {
    if (this.state.hasError) {
      const containerClass = this.props.compact
        ? 'min-h-[60vh] flex items-center justify-center p-6'
        : 'min-h-screen flex items-center justify-center bg-[var(--md-surface)] p-6';

      return (
        <div className={containerClass} role="alert">
          <div className="max-w-md w-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 rounded-[28px] p-8 text-center">
            <h1 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed break-words">
              {this.state.message}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-5 py-2.5 text-sm font-semibold rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:bg-[var(--md-primary-hover)] transition-colors"
              >
                Try again
              </button>
              {this.props.onReset && (
                <button
                  type="button"
                  onClick={this.handleHome}
                  className="px-5 py-2.5 text-sm font-semibold rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 transition-all"
                >
                  Back to home
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
