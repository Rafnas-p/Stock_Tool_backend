import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-lg font-semibold text-white">Something went wrong</p>
          <p className="max-w-md text-sm text-groww-muted">{String(this.state.error)}</p>
          <button
            type="button"
            className="rounded-xl bg-groww-accent2 px-4 py-2 text-sm font-medium text-white transition hover:brightness-110"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
