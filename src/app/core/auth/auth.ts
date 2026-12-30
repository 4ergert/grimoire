import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { tr } from '../i18n/i18n';
import { AuthBackend } from './auth-backend';
import { Session, cleanUsername } from './session';

/** The account of the user: who is signed in, and what can be done with the account. */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly backend = inject(AuthBackend);
  private readonly session = signal<Session | null>(null);
  /** The signed-in user, or `null`. */
  readonly user = this.session.asReadonly();
  readonly emailVerified = computed(() => this.session()?.emailVerified === true);
  /** The username from the profile, or `null` while loading, when signed out, or when it is unreadable. */
  readonly username = computed(() => this.session()?.username ?? null);
  /** Whether the last attempt to read the username failed. */
  readonly usernameUnavailable = computed(() => this.session()?.usernameUnavailable === true);

  constructor() {
    const stopWatching = this.backend.watchSession((session) => this.session.set(session));
    inject(DestroyRef).onDestroy(stopWatching);
  }

  /** Signs in with email and password. */
  async login(email: string, password: string): Promise<void> {
    await this.backend.login(email, password);
  }

  /**
   * Creates an account and sends a verification email.
   *
   * @param username - Whitespace is trimmed and collapsed; 4 to 42 letters, digits, underscores and single spaces.
   * @throws Error if the username is invalid (checked before the account is created).
   * @throws UsernameTakenError if the username belongs to another account.
   * @throws AggregateError if the account may be half created, or the email could not be sent.
   */
  async register(username: string, email: string, password: string): Promise<void> {
    await this.backend.register(cleanUsername(username), email, password);
  }

  /** @throws Error if nobody is signed in or the email address is already verified. */
  async sendVerificationEmail(): Promise<void> {
    const user = this.user();
    if (!user) throw new Error(tr('Please sign in to request a verification email.'));
    if (user.emailVerified) throw new Error(tr('Your email address is already verified.'));
    await this.backend.sendVerificationEmail();
  }

  async logout(): Promise<void> {
    await this.backend.logout();
  }

  /**
   * Asks the backend again whether the email address is verified, and updates {@link Auth.emailVerified}.
   *
   * @throws Error if nobody is signed in, or if the signed-in user changed in the meantime.
   */
  async refreshVerification(): Promise<boolean> {
    if (!this.user()) throw new Error(tr('Please sign in to check your email verification.'));
    return this.backend.refreshVerification();
  }

  /**
   * Deletes the signed-in user's data and then the account itself.
   *
   * @param password - The current password, required to confirm the deletion.
   * @throws Error if nobody is signed in or the password is empty.
   * @throws AggregateError if the data was deleted but the account could not be; the deletion can be retried.
   */
  async deleteAccount(password: string): Promise<void> {
    if (!this.user()?.email || !password) {
      throw new Error(tr('Please sign in and enter your current password to delete your account.'));
    }
    await this.backend.deleteAccount(password);
  }
}
