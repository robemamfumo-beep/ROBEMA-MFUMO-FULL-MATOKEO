import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F6F4] dark:bg-[#0A1210] flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111B18] p-6 shadow-lg space-y-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-red-50 dark:bg-red-950/50 flex items-center justify-center text-red-600 dark:text-red-400">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-[#0C2B23] dark:text-white">
              ROBEMA MFUMO
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#025C47] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#014737] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Pakia Upya / Reload</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
