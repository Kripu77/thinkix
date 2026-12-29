'use client';

import { Component, type ReactNode } from 'react';
import { Button } from '@thinkix/ui';
import { logger } from '../logger';

interface ErrorBoundaryState {
  error: Error | null;
}

export class CollaborationErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    logger.error('Collaboration error', error);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        className="absolute bottom-18 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-card py-2 pr-2 pl-3 text-sm whitespace-nowrap shadow-float"
        role="alert"
      >
        Live sharing stopped. Your board is safe.
        <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
          Reconnect
        </Button>
      </div>
    );
  }
}
