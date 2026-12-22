import assert from 'node:assert/strict';
import test from 'node:test';
import { getSafeErrorMessage, SAFE_ERROR_FALLBACK, UserFacingError } from './errorMessages.ts';

test('maps recognized API codes to user-facing messages without using response text', () => {
  assert.equal(
    getSafeErrorMessage({
      status: 403,
      code: 'FORBIDDEN',
      message: 'permission denied at /srv/findstay/AuthService.java',
    }),
    'You do not have permission to do this.',
  );
});

test('maps recognized HTTP statuses to safe messages for unknown API codes', () => {
  assert.equal(
    getSafeErrorMessage({
      status: 400,
      code: 'HTTP_ERROR',
      message: 'ERROR: SELECT * FROM private_users',
    }),
    'Please check your information and try again.',
  );
});

test('uses the fallback for unknown API statuses and raw provider messages', () => {
  assert.equal(
    getSafeErrorMessage({
      status: 418,
      code: 'PROVIDER_FAILURE',
      message: 'Supabase rejected request at /app/Auth.java',
    }),
    SAFE_ERROR_FALLBACK,
  );
});

test('uses a context-specific fallback for server errors', () => {
  assert.equal(
    getSafeErrorMessage(
      { status: 500, code: 'INTERNAL_ERROR', message: 'stack trace SELECT * FROM secrets' },
      'Unable to save this change right now.',
    ),
    'Unable to save this change right now.',
  );
});

test('preserves explicitly mapped authentication guidance', () => {
  assert.equal(
    getSafeErrorMessage({ code: 'invalid_credentials', message: 'raw provider detail' }),
    'Invalid email or password. Please try again.',
  );
});

test('maps Google OAuth verification failures to clear guidance', () => {
  assert.equal(
    getSafeErrorMessage({
      status: 400,
      code: 'validation_failed',
      message: 'verification failed',
    }),
    'We could not verify your sign-in request. Please try again.',
  );
});

test('preserves explicit client-side UserFacingError messages', () => {
  assert.equal(
    getSafeErrorMessage(
      new UserFacingError('"photo.webp" exceeds the 5 MB upload limit.'),
      'Photo upload failed. Please retry.',
    ),
    '"photo.webp" exceeds the 5 MB upload limit.',
  );
});
