// What the sign-in page says when someone lands back on it after a link didn't work.
export type SignInError = 'browser' | 'expired' | 'link';

export function signInErrorMessage(code: string | null): string | null {
  switch (code) {
    case 'browser':
      return "That link opened in a different browser from the one you asked from, so it couldn't sign you in. Enter your email below and we'll send a new one, or type the code from the email.";
    case 'expired':
      return 'That link has expired or was already used. Enter your email and we’ll send a new one.';
    case 'link':
      return 'That sign-in link wasn’t complete. Enter your email and we’ll send a new one.';
    default:
      return null;
  }
}

// Codes in the sign-in email are 6 to 8 digits depending on the project setting.
export function cleanCode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 8 ? digits : null;
}
