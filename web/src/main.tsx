import React from 'react';
import ReactDOM from 'react-dom/client';
import * as Sentry from '@sentry/react';
import { App } from './App';
import { initSentry } from './lib/sentry';
import './theme/tokens.css';
import './index.css';
import './typography.css';

initSentry();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary
      fallback={({ resetError }) => (
        <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-earth">
          <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-card p-6 text-center shadow-sm">
            <h1 className="font-display text-subtitle font-bold text-earth">
              Something went wrong
            </h1>
            <p className="mt-2 text-caption text-earth/75">
              An unexpected error occurred. Our team has been notified.
            </p>
            <button
              type="button"
              onClick={resetError}
              className="mt-4 inline-flex items-center justify-center rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover"
            >
              Try again
            </button>
          </div>
        </main>
      )}
    >
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>
);
