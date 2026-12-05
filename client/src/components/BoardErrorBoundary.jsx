import React from 'react';

/**
 * Catches a crash inside one game's board so the whole app doesn't go blank.
 * The room, socket and seat are untouched: "Try again" re-mounts the board
 * with the latest view, and leaving still works.
 */
export default class BoardErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[board] crashed:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-safe">
        <div className="panel p-6 text-center max-w-sm w-full flex flex-col gap-4" role="alert">
          <div>
            <p className="font-display font-bold text-lg">This table hit a snag.</p>
            <p className="text-muted text-sm mt-1">
              Your seat is safe. Try again, or leave and rejoin with the room code.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
          {this.props.leaveAction}
        </div>
      </div>
    );
  }
}
