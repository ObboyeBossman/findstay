export const SAFE_ERROR_FALLBACK = 'Something went wrong. Please try again.';

export class UserFacingError extends Error {
  readonly userFacing = true;

  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

const apiCodeMessages: Record<string, string> = {
  bad_request: 'Please check your information and try again.',
  validation_failed: 'Please check the information you entered and try again.',
  unauthenticated: 'Please sign in again to continue.',
  forbidden: 'You do not have permission to do this.',
  not_found: 'The requested item could not be found.',
  method_not_allowed: 'This action is not available right now.',
  conflict: 'This change conflicts with the current state. Refresh and try again.',
  unsupported_media_type: 'This file type is not supported.',
  business_rule_violation: 'This action cannot be completed right now.',
  rate_limited: 'Too many requests. Please wait and try again.',
};

const statusMessages: Record<number, string> = {
  400: 'Please check your information and try again.',
  401: 'Please sign in again to continue.',
  403: 'You do not have permission to do this.',
  404: 'The requested item could not be found.',
  405: 'This action is not available right now.',
  409: 'This change conflicts with the current state. Refresh and try again.',
  413: 'This file is too large. Choose a smaller file and try again.',
  415: 'This file type is not supported.',
  422: 'This action cannot be completed right now.',
  429: 'Too many requests. Please wait and try again.',
};

const authCodeMessages: Record<string, string> = {
  email_not_confirmed: 'Please confirm your email before signing in.',
  invalid_credentials: 'Invalid email or password. Please try again.',
  verification_failed: 'We could not verify your sign-in request. Please try again.',
  email_address_invalid: 'Enter a valid email address.',
  weak_password: 'Choose a stronger password and try again.',
  same_password: 'Choose a new password.',
  user_already_exists: 'An account with this email already exists. Try signing in instead.',
  user_not_found: 'No account was found for this email.',
  otp_expired: 'That code is invalid or has expired. Request a new code and try again.',
  token_expired: 'This link or code has expired. Request a new one and try again.',
  signup_disabled: 'New account registration is not available right now. Please try again later.',
  captcha_failed: 'The verification check could not be completed. Please try again.',
  over_email_send_rate_limit: 'Please wait before requesting another email.',
  over_sms_send_rate_limit: 'Please wait before requesting another code.',
  rate_limit_exceeded: 'Too many attempts. Please wait and try again.',
};

export function getSafeErrorMessage(error: unknown, fallback = SAFE_ERROR_FALLBACK): string {
  if (error instanceof UserFacingError && error.message.trim()) {
    return error.message;
  }

  if (error && typeof error === 'object') {
    const possible = error as {
      code?: unknown;
      status?: unknown;
      message?: unknown;
      userFacing?: unknown;
    };
    if (possible.userFacing === true && typeof possible.message === 'string' && possible.message.trim()) {
      return possible.message;
    }
    const code = typeof possible.code === 'string' ? possible.code.toLowerCase() : '';
    const status = typeof possible.status === 'number' ? possible.status : undefined;

    if (status && status >= 500) return fallback;

    if (
      typeof possible.message === 'string' &&
      /verification failed|failed to verify/i.test(possible.message)
    ) {
      return 'We could not verify your sign-in request. Please try again.';
    }

    if (code && authCodeMessages[code]) return authCodeMessages[code];
    if (code && apiCodeMessages[code]) return apiCodeMessages[code];

    if (typeof possible.message === 'string') {
      const message = possible.message.toLowerCase();
      if (message.includes('email not confirmed')) {
        return 'Please confirm your email before signing in.';
      }
      if (message.includes('invalid login credentials') || message.includes('invalid email or password')) {
        return 'Invalid email or password. Please try again.';
      }
      if (message.includes('already registered') || message.includes('already exists')) {
        return 'An account with this email already exists. Try signing in instead.';
      }
      if (message.includes('email address')) {
        return 'Enter a valid email address.';
      }
      if (message.includes('otp') && message.includes('expired')) {
        return 'That code is invalid or has expired. Request a new code and try again.';
      }
      if (message.includes('token') && message.includes('expired')) {
        return 'This link or code has expired. Request a new one and try again.';
      }
    }

    if (status !== undefined && statusMessages[status]) {
      return statusMessages[status];
    }
  }

  return fallback;
}
