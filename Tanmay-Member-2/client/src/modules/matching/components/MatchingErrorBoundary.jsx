import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class MatchingErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-8 max-w-md rounded-3xl border border-rose-500/40 bg-slate-900 p-6 text-center">
          <AlertTriangle className="mx-auto mb-3 h-9 w-9 text-rose-400" />
          <h3 className="text-base font-bold text-white">Matching View Interrupted</h3>
          <p className="mt-1 text-xs text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Recover</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
