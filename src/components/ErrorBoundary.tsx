import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || '界面渲染遇到未预期异常',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('[CS2 Tactical Studio ErrorBoundary]', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="h-dvh w-screen flex items-center justify-center bg-[#0B0E13] text-slate-200 p-6">
          <div className="max-w-md w-full rounded border border-[#253041] bg-[#11161F] p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-[#E5484D] font-bold text-sm mb-2">
              <AlertTriangle className="w-4 h-4" />
              战术工作台遇到了异常
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mb-4 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="h-8 px-3 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 恢复工作台
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
