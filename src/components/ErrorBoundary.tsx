import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(msg);
      if (parsed && typeof parsed.error === 'string') {
        msg = parsed.error;
      }
    } catch {
      // plain text error
    }
    return { hasError: true, message: msg };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#101010] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#171717] border border-white/10 p-8 text-center">
            <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-3">SWEETPOT PRODUCTS</p>
            <h1 className="font-display text-3xl mb-3">Something went wrong</h1>
            <p className="text-sm text-white/70 mb-6 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
