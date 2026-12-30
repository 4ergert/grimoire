import { Injectable, inject } from '@angular/core';
import { FirebaseError } from 'firebase/app';
import type { User } from 'firebase/auth';
import { AppError, AppErrorCode } from '../app-error';
import { Firebase } from '../firebase';
import { tr } from '../i18n/i18n';
import { AuthBackend } from './auth-backend';
import { Session, UsernameTakenError, isValidUsername } from './session';

const ERROR_CODES: Partial<Record<string, AppErrorCode>> = {
  'auth/invalid-credential': 'wrong-credentials',
  'auth/invalid-login-credentials': 'wrong-credentials',
  'auth/user-not-found': 'wrong-credentials',
  'auth/wrong-password': 'wrong-credentials',
  'auth/email-already-in-use': 'email-taken',
  'auth/weak-password': 'weak-password',
  'auth/password-does-not-meet-requirements': 'password-rules',
  'auth/invalid-email': 'invalid-email',
  'auth/too-many-requests': 'too-many-requests',
  'auth/network-request-failed': 'offline',
  'auth/operation-not-allowed': 'sign-in-disabled',
  PERMISSION_DENIED: 'permission-denied',
  'permission-denied': 'permission-denied',
};

/**
 * Accounts with Firebase Authentication. The Realtime Database holds the profile under
 * `users/<uid>` and reserves each username under `usernames/<lowercase name>`.
 */
@Injectable()
export class FirebaseAuth extends AuthBackend {
  private readonly firebase = inject(Firebase);
  private readonly api = this.firebase.api;

  private listener: (session: Session | null) => void = () => {};
  private user: User | null = null;
  // Kept apart from `user.emailVerified`, which `reload` changes before the token is refreshed.
  private emailVerified = false;
  private username: string | null = null;
  private usernameUnavailable = false;

  watchSession(listener: (session: Session | null) => void): () => void {
    this.listener = listener;
    let stopUsername: (() => void) | undefined;
    const stopUser = this.api.onAuthStateChanged(this.firebase.auth, (user) => {
      stopUsername?.();
      this.username = null;
      this.usernameUnavailable = false;
      this.show(user);
      stopUsername = user ? this.watchUsername(user.uid) : undefined;
    });
    return () => {
      stopUsername?.();
      stopUser();
    };
  }

  async register(username: string, email: string, password: string): Promise<void> {
    const { user } = await request(() =>
      this.api.createUserWithEmailAndPassword(this.firebase.auth, email, password));
    try {
      await this.saveProfile(user, username);
    } catch (error) {
      await this.undoRegistration(user, username, error);
      throw toAppError(error);
    }
    this.show(user);
    try {
      await this.sendVerificationEmail();
    } catch (error) {
      throw new AggregateError(
        [error],
        tr('Your account was created, but the verification email could not be sent. Please try sending it again.'),
      );
    }
  }

  async login(email: string, password: string): Promise<void> {
    await request(() => this.api.signInWithEmailAndPassword(this.firebase.auth, email, password));
  }

  async logout(): Promise<void> {
    await request(() => this.api.signOut(this.firebase.auth));
  }

  /** The email is always in English. */
  async sendVerificationEmail(): Promise<void> {
    const user = this.signedInUser();
    this.firebase.auth.languageCode = 'en';
    await request(() =>
      this.api.sendEmailVerification(user, { url: 'https://grimoire.julian-hergert.de/' }));
  }

  async refreshVerification(): Promise<boolean> {
    const user = this.signedInUser();
    await request(() => this.api.reload(user));
    await request(() => user.getIdToken(true));
    if (this.user !== user) throw new Error(tr('Your session changed. Please sign in again.'));
    this.show(user);
    return user.emailVerified;
  }

  async deleteAccount(password: string): Promise<void> {
    const user = this.signedInUser();
    const credential = this.api.EmailAuthProvider.credential(user.email!, password);
    await request(() => this.api.reauthenticateWithCredential(user, credential));
    await this.deleteData(user.uid);
    try {
      await this.api.deleteUser(user);
    } catch (error) {
      throw new AggregateError(
        [error],
        tr('Your profile and saved games were deleted, but your sign-in account could not be deleted. Please retry account deletion or contact support.'),
      );
    }
    this.show(null);
  }

  private async saveProfile(user: User, username: string): Promise<void> {
    await this.api.updateProfile(user, { displayName: username });
    await this.api.update(this.ref(), {
      [`users/${user.uid}`]: { username },
      [`usernames/${username.toLowerCase()}`]: user.uid,
    });
  }

  /**
   * Removes the account of a failed registration.
   *
   * @throws UsernameTakenError if the username belongs to another account.
   * @throws AggregateError if the account could not be removed completely.
   */
  private async undoRegistration(user: User, username: string, cause: unknown): Promise<void> {
    let nameTaken: boolean;
    try {
      nameTaken = await this.removeNewAccount(user, username);
    } catch (rollbackError) {
      throw new AggregateError(
        [cause, rollbackError],
        tr('Registration failed and the new account could not be fully removed. Please sign in to delete it or contact support.'),
      );
    }
    if (nameTaken) throw new UsernameTakenError();
  }

  /** @returns Whether the username is reserved by another account. */
  private async removeNewAccount(user: User, username: string): Promise<boolean> {
    const key = username.toLowerCase();
    const [profile, reservation] = await Promise.all([
      this.api.get(this.ref(`users/${user.uid}`)),
      this.api.get(this.ref(`usernames/${key}`)),
    ]);
    // The write may have reached the server although it reported an error.
    if (profile.exists()) {
      if (profile.child('username').val() !== username || reservation.val() !== user.uid) {
        throw new Error('The saved profile and username reservation do not match.');
      }
      await this.api.update(this.ref(), { [`users/${user.uid}`]: null, [`usernames/${key}`]: null });
    } else if (reservation.val() === user.uid) {
      throw new Error('The username reservation exists without its profile.');
    }
    await this.api.deleteUser(user);
    return reservation.exists() && reservation.val() !== user.uid;
  }

  /** Removes the games, the profile and the username reservation in one atomic update. */
  private async deleteData(userId: string): Promise<void> {
    const profile = await request(() => this.api.get(this.ref(`users/${userId}`)));
    const changes: Record<string, null> = { [`gameLibrary/${userId}`]: null };
    if (profile.exists()) {
      const username: unknown = profile.child('username').val();
      if (typeof username !== 'string' || !isValidUsername(username)) {
        throw new Error(tr('The username must be migrated before this account can be deleted. Please contact support.'));
      }
      changes[`users/${userId}`] = null;
      changes[`usernames/${username.toLowerCase()}`] = null;
    }
    await request(() => this.api.update(this.ref(), changes));
  }

  private watchUsername(userId: string): () => void {
    return this.api.onValue(this.ref(`users/${userId}/username`), (snapshot) => {
      const value: unknown = snapshot.val();
      this.username = typeof value === 'string' ? value : null;
      this.usernameUnavailable = false;
      this.report();
    }, (error) => {
      console.error('Username could not be loaded', error);
      this.usernameUnavailable = true;
      this.report();
    });
  }

  private show(user: User | null): void {
    this.user = user;
    this.emailVerified = user?.emailVerified === true;
    this.report();
  }

  private report(): void {
    this.listener(this.user && {
      id: this.user.uid,
      email: this.user.email,
      emailVerified: this.emailVerified,
      username: this.username,
      usernameUnavailable: this.usernameUnavailable,
    });
  }

  private signedInUser(): User {
    if (!this.user) throw new Error(tr('Your session changed. Please sign in again.'));
    return this.user;
  }

  private ref(path?: string) {
    return this.api.ref(this.firebase.database, path);
  }
}

/** Runs a Firebase request and translates its error. */
async function request<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw toAppError(error);
  }
}

/** Known Firebase errors become an {@link AppError}; all others stay as they are. */
function toAppError(error: unknown): unknown {
  const code = error instanceof FirebaseError ? ERROR_CODES[error.code] : undefined;
  return code ? new AppError(code, error) : error;
}
