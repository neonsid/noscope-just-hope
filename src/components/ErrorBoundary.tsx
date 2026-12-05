import { Component, type ErrorInfo, type ReactNode } from 'react'
import { debugReport, logEvent } from '../lib/debug'

interface State {
  error: Error | null
  copied: boolean
}

/** Catches render crashes, logs them with the component stack and offers a way out. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, copied: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logEvent('error', 'render_crash', { error, componentStack: info.componentStack }, error.message)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 bg-white px-6 text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="text-sm text-slate-500">
          Your homes are saved. The error has been logged; you can also copy a debug report to share.
        </p>
        <code className="rounded-lg bg-slate-100 p-3 text-left text-xs break-words text-slate-700">
          {this.state.error.message}
        </code>
        <button
          className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white"
          onClick={() => location.reload()}
        >
          Reload app
        </button>
        <button
          className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200"
          onClick={() => navigator.clipboard?.writeText(debugReport()).then(() => this.setState({ copied: true }))}
        >
          {this.state.copied ? 'Copied' : 'Copy debug report'}
        </button>
      </div>
    )
  }
}
