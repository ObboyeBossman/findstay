import React from 'react';
import { Home } from '../components/icons';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto flex max-w-lg flex-col items-center justify-center py-20 text-center">
    <span className="rounded-full bg-surface-muted px-3 py-1 text-caption font-semibold text-olive">
      404 · Page not found
    </span>
    <h1 className="mt-4 font-display text-heading-3 font-bold text-earth">
      We couldn&apos;t find that page
    </h1>
    <p className="mt-2 text-body-2 text-earth/75">
      The stay or page you&apos;re looking for may have moved or is no longer available.
    </p>
    <Link
      to="/"
      className="mt-6 inline-flex min-h-touch items-center gap-2 rounded-full bg-olive px-6 py-3 text-body-2 font-semibold text-on-brand transition-colors hover:bg-olive-hover"
    >
      <Home className="h-4 w-4" aria-hidden="true" />
      <span>Back to FindStay</span>
    </Link>
  </div>
);
