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
      <div className="flex flex-col items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 p-4">
        <p className="mb-2 text-sm text-destructive">Collaboration connection error</p>
        <p className="mb-3 text-xs text-destructive">{this.state.error.message}</p>
        <Button variant="outline" size="sm" onClick={() => this.setState({ error: null })}>
          Retry
        </Button>
      </div>
    );
  }
}
