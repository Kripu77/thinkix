'use client';

import { Component, type ReactNode } from 'react';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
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
        className="absolute inset-x-0 bottom-18 z-50 mx-auto flex w-fit items-center gap-3 rounded-lg bg-card py-2 pr-2 pl-3 text-sm whitespace-nowrap shadow-float"
        role="alert"
      >
        Live sharing stopped. Your board is safe.
        <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
          <ArrowClockwiseIcon />
          Reconnect
        </Button>
      </div>
    );
  }
}
