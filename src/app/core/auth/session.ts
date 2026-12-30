import { tr } from '../i18n/i18n';

/** The signed-in user as the app sees it, whatever the backend is. */
export interface Session {
  id: string;
  email: string | null;
  emailVerified: boolean;
  /** `null` while loading or when the profile is unreadable. */
  username: string | null;
  /** Whether the last attempt to read the username failed. */
  usernameUnavailable: boolean;
}

/** Whether `name` has 4 to 42 letters, digits and underscores, with single spaces between words. */
export function isValidUsername(name: string): boolean {
  return name.length >= 4 && name.length <= 42 && /^[A-Za-z0-9_]+(?: [A-Za-z0-9_]+)*$/.test(name);
}

/**
 * Trims the input and collapses whitespace.
 *
 * @throws Error if the result is not a valid username.
 */
export function cleanUsername(input: string): string {
  const name = input.trim().replace(/\s+/g, ' ');
  if (!isValidUsername(name)) {
    throw new Error(tr('Names must contain 4 to 42 letters, numbers, underscores, and single spaces between words.'));
  }
  return name;
}

/** Thrown by a registration when the requested username belongs to another account. */
export class UsernameTakenError extends Error {
  constructor() {
    super(tr('This name is already in use.'));
  }
}
