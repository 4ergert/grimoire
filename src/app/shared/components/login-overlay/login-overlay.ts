import { Component, inject, signal } from '@angular/core';
import { FirebaseError } from 'firebase/app';
import { RouterLink } from '@angular/router';
import { Auth, UsernameTakenError } from '../../services/auth';
import { MenuOverlay } from '../menu-overlay/menu-overlay';
import { PlayGround } from '../play-ground/play-ground';
import { GameLibrary } from '../game-library/game-library';
import { GameFolder, GameLibrary as Library, OpenedGame } from '../../services/game-library';
import { CustomButton } from '../button/button';
import { LegalFooter } from '../legal-footer/legal-footer';
import { LanguageSwitcher } from '../language-switcher/language-switcher';
import { AboutDialog } from '../about-dialog/about-dialog';
import { TranslatePipe } from '../../i18n/translate-pipe';
import { tr } from '../../i18n/i18n';

type AuthField = 'name' | 'email' | 'password' | 'confirm-password' | 'terms';
type FieldErrors = Partial<Record<AuthField, string>>;
const MAX_AUTH_FIELD_LENGTH = 42;
const MIN_NAME_LENGTH = 4;
const MIN_PASSWORD_LENGTH = 8;

/** Root view that handles sign-in/registration, guest mode and the signed-in menu, game and library flows. */
@Component({
  selector: 'login-overlay',
  imports: [MenuOverlay, PlayGround, GameLibrary, RouterLink, CustomButton, LegalFooter, LanguageSwitcher, AboutDialog, TranslatePipe],
  templateUrl: './login-overlay.html',
  styleUrl: './login-overlay.scss',
})
export class LoginOverlay {
  readonly auth = inject(Auth);
  private readonly library = inject(Library);
  readonly isSignUp = signal(false);
  readonly passwordVisible = signal(false);
  readonly confirmationPasswordVisible = signal(false);
  readonly isPlaying = signal(false);
  /** Whether the user continues without an account. */
  readonly guest = signal(false);
  readonly aboutOpen = signal(false);
  /** Whether the current game is played against the computer. */
  readonly computerGame = signal(false);
  /** Whether an auth request is in flight; guards against duplicate submissions. */
  readonly pending = signal(false);
  readonly error = signal('');
  /** Validation messages per form field; filled only after the first submit attempt. */
  readonly fieldErrors = signal<FieldErrors>({});
  private validationAttempted = false;
  readonly verificationNotice = signal('');
  readonly libraryOpen = signal(false);
  /** PGN handed to the library for saving. */
  readonly savePgn = signal('');
  /** The saved game opened on the board, or `null`. */
  readonly openedGame = signal<OpenedGame | null>(null);
  /** PGN of the opened game as last written; the board keeps its state while this changes. */
  readonly storedPgn = signal('');
  /** The folder being practised, or `null` outside training. */
  readonly trainingFolder = signal<GameFolder | null>(null);

  startGuest(): void {
    this.error.set('');
    this.resetValidation();
    this.guest.set(true);
  }

  leaveGuest(): void {
    this.guest.set(false);
  }

  /** Starts practising a folder; requires a verified email. */
  startTraining(folder: GameFolder): void {
    if (!this.requireVerifiedEmail()) return;
    this.computerGame.set(false);
    this.trainingFolder.set(folder);
    this.closeSavedGame();
    this.isPlaying.set(true);
    this.libraryOpen.set(false);
  }

  /** Leaves any running game and training and goes back to the menu. */
  returnToMenu(): void {
    this.computerGame.set(false);
    this.isPlaying.set(false);
    this.closeSavedGame();
    this.trainingFolder.set(null);
  }

  /**
   * Opens the game library; requires a verified email.
   *
   * @param pgn - Game to offer for saving; empty to just browse.
   */
  openLibrary(pgn = ''): void {
    if (!this.requireVerifiedEmail()) return;
    this.savePgn.set(pgn);
    this.libraryOpen.set(true);
  }

  /** Opens a saved game on the board and closes the library; requires a verified email. */
  openSavedGame(game: OpenedGame): void {
    if (!this.requireVerifiedEmail()) return;
    this.error.set('');
    this.computerGame.set(false);
    this.trainingFolder.set(null);
    this.openedGame.set(game);
    this.storedPgn.set(game.pgn);
    this.isPlaying.set(true);
    this.libraryOpen.set(false);
  }

  /** Writes the changed PGN back to the opened saved game; ignored while a request is pending. */
  async updateSavedGame(pgn: string): Promise<void> {
    const game = this.openedGame();
    if (!game || this.pending() || !this.requireVerifiedEmail()) return;
    this.error.set('');
    this.pending.set(true);
    try {
      await this.library.update(game.folderId, game.gameId, pgn);
      this.storedPgn.set(pgn);
    } catch (error) {
      console.error('Saved game could not be updated', error);
      this.error.set(
        error instanceof Error
          ? error.message
          : tr('The game library could not be accessed. Please try again.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  private closeSavedGame(): void {
    this.openedGame.set(null);
    this.storedPgn.set('');
  }

  /**
   * Starts a fresh game; requires a verified email.
   *
   * @param computer - Whether to play against the computer.
   */
  startPlaying(computer = false): void {
    if (!this.requireVerifiedEmail()) return;
    this.computerGame.set(computer);
    this.trainingFolder.set(null);
    this.closeSavedGame();
    this.isPlaying.set(true);
  }

  /** Starts a fresh game from the library and closes the library. */
  startCreating(): void {
    this.startPlaying();
    this.libraryOpen.set(false);
  }

  /** Toggles between sign-in and registration, clearing the form, errors and password visibility. */
  switchAuthMode(form: HTMLFormElement): void {
    form.reset();
    this.error.set('');
    this.resetValidation();
    this.passwordVisible.set(false);
    this.confirmationPasswordVisible.set(false);
    this.isSignUp.update((value) => !value);
  }

  private resetValidation(): void {
    this.validationAttempted = false;
    this.fieldErrors.set({});
  }

  /** Clears the general error and, once a submit was attempted, re-validates the fields live. */
  validateOnInput(form: HTMLFormElement): void {
    this.error.set('');
    if (this.validationAttempted) this.fieldErrors.set(this.validate(form));
  }

  private validate(form: HTMLFormElement): FieldErrors {
    const data = new FormData(form);
    const rawName = String(data.get('name') ?? '');
    const rawEmail = String(data.get('email') ?? '');
    const name = rawName.trim().replace(/\s+/g, ' ');
    const email = rawEmail.trim();
    const password = String(data.get('password') ?? '');
    const errors: FieldErrors = {};
    const emailInput = form.elements.namedItem('email');
    if (!(emailInput instanceof HTMLInputElement)) {
      throw new Error('Authentication form is missing its email field');
    }

    if (this.isSignUp()) {
      if (!name) errors.name = tr('Please enter a name.');
      else if (rawName.length > MAX_AUTH_FIELD_LENGTH) errors.name = tr('Please enter no more than 42 characters.');
      else if (name.length < MIN_NAME_LENGTH) errors.name = tr('Please enter at least 4 characters.');
      else if (!/^[A-Za-z0-9_]+(?: [A-Za-z0-9_]+)*$/.test(name)) {
        errors.name = tr('Use letters A-Z, numbers, underscores, and single spaces between words.');
      }
    }
    if (!email) errors.email = tr('Please enter your email address.');
    else if (rawEmail.length > MAX_AUTH_FIELD_LENGTH) errors.email = tr('Please enter no more than 42 characters.');
    else if (emailInput.validity.typeMismatch) errors.email = tr('Please enter a valid email address.');
    if (!password) errors.password = tr('Please enter your password.');
    else if (password.length > MAX_AUTH_FIELD_LENGTH) errors.password = tr('Please enter no more than 42 characters.');
    else if (this.isSignUp() && password.length < MIN_PASSWORD_LENGTH) {
      errors.password = tr('Please enter at least 8 characters.');
    }
    if (this.isSignUp()) {
      const confirmation = String(data.get('confirm-password') ?? '');
      if (!confirmation) errors['confirm-password'] = tr('Please confirm your password.');
      else if (confirmation.length > MAX_AUTH_FIELD_LENGTH) errors['confirm-password'] = tr('Please enter no more than 42 characters.');
      else if (password !== confirmation) errors['confirm-password'] = tr('The passwords do not match.');
      if (data.get('accept-terms') !== 'on') {
        errors.terms = tr('You must accept the Terms of Use to create an account.');
      }
    }
    return errors;
  }

  /**
   * Validates the form and then logs in or registers, depending on the mode.
   *
   * Ignored while a request is pending. On invalid input the first invalid field is focused. After a registration
   * that created an account but failed later, the form is reset, since the user is already signed in.
   * A taken username is shown as a name field error instead of the general error.
   */
  async submit(event: Event, form: HTMLFormElement): Promise<void> {
    event.preventDefault();
    if (this.pending()) return;
    this.error.set('');
    this.verificationNotice.set('');
    this.validationAttempted = true;
    const errors = this.validate(form);
    this.fieldErrors.set(errors);
    const firstInvalid = (['name', 'email', 'password', 'confirm-password', 'terms'] as const)
      .find((field) => errors[field]);
    if (firstInvalid) {
      const input = form.elements.namedItem(firstInvalid === 'terms' ? 'accept-terms' : firstInvalid);
      if (input instanceof HTMLElement) input.focus();
      return;
    }

    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const username = String(data.get('name') ?? '').trim().replace(/\s+/g, ' ');

    this.pending.set(true);
    try {
      if (this.isSignUp()) {
        await this.auth.register(username, email, password);
        this.verificationNotice.set(tr('Verification email sent. Please check your inbox and spam folder.'));
      } else {
        await this.auth.login(email, password);
      }
      form.reset();
      this.resetValidation();
    } catch (error) {
      if (this.isSignUp() && this.auth.user()) form.reset();
      if (error instanceof UsernameTakenError) {
        this.fieldErrors.set({ name: error.message });
        const name = form.elements.namedItem('name');
        if (name instanceof HTMLInputElement) name.focus();
      } else {
        this.error.set(this.errorMessage(error));
      }
    } finally {
      this.pending.set(false);
    }
  }

  /** Requests another verification email; ignored while a request is pending. */
  async resendVerificationEmail(): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      await this.auth.sendVerificationEmail();
      this.verificationNotice.set(tr('Verification email sent. Please check your inbox and spam folder.'));
    } catch (error) {
      console.error('Verification email could not be sent', error);
      this.error.set(
        error instanceof FirebaseError && error.code === 'auth/too-many-requests'
          ? tr('Too many requests. Please wait before requesting another verification email.')
          : tr('The verification email could not be sent. Please try again later.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  /** Rechecks whether the email is verified and shows a notice if it is not; ignored while a request is pending. */
  async checkVerification(): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      if (!(await this.auth.refreshVerification())) {
        this.verificationNotice.set(
          tr('Your email is not verified yet. Open the link in your email, then check again.'),
        );
      }
    } catch (error) {
      console.error('Email verification check failed', error);
      this.error.set(tr('Verification could not be checked. Please try again or sign in again.'));
    } finally {
      this.pending.set(false);
    }
  }

  /** Whether the user is signed in with a verified email; otherwise sets an error and returns `false`. */
  private requireVerifiedEmail(): boolean {
    if (this.auth.user() && this.auth.emailVerified()) return true;
    this.error.set(tr('Please verify your email address before using this feature.'));
    return false;
  }

  /** Signs out and, on success, closes any running game and the library. */
  async logout(): Promise<void> {
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      await this.auth.logout();
      this.computerGame.set(false);
      this.isPlaying.set(false);
      this.libraryOpen.set(false);
      this.savePgn.set('');
      this.closeSavedGame();
    } catch (error) {
      this.error.set(this.errorMessage(error));
    } finally {
      this.pending.set(false);
    }
  }

  /**
   * Deletes the account after password confirmation and returns to the sign-in screen on success.
   *
   * @param password - The current password.
   */
  async deleteAccount(password: string): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.pending.set(true);
    try {
      await this.auth.deleteAccount(password);
      this.returnToMenu();
      this.libraryOpen.set(false);
      this.savePgn.set('');
      this.guest.set(false);
      this.isSignUp.set(false);
    } catch (error) {
      console.error('Account deletion failed', error);
      this.error.set(
        error instanceof AggregateError
          ? error.message
          : error instanceof FirebaseError &&
              ['auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(error.code)
            ? tr('The password is incorrect. Your account was not deleted.')
            : tr('Account deletion could not be completed. Please retry or contact support.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  /** Maps an error to a user-facing message; unknown errors are logged and replaced by a generic one. */
  private errorMessage(error: unknown): string {
    if (error instanceof AggregateError) {
      return error.message;
    }
    if (error instanceof FirebaseError) {
      switch (error.code) {
        case 'auth/invalid-credential':
        case 'auth/user-not-found':
        case 'auth/wrong-password':
          return tr('The email or password is incorrect.');
        case 'auth/email-already-in-use':
          return tr('An account with this email already exists.');
        case 'auth/weak-password':
          return tr('Please choose a stronger password with at least 8 characters.');
        case 'auth/password-does-not-meet-requirements':
          return tr('The password does not meet the password requirements. Please use at least 8 characters.');
        case 'auth/invalid-email':
          return tr('Please enter a valid email address.');
        case 'auth/too-many-requests':
          return tr('Too many attempts. Please try again later.');
        case 'auth/network-request-failed':
          return tr('Connection failed. Please check your internet connection.');
        case 'auth/operation-not-allowed':
          return tr('Email/password sign-in is not enabled in Firebase.');
        case 'PERMISSION_DENIED':
        case 'permission-denied':
          return tr('The profile could not be saved. Check the Firebase database rules and try registering again.');
      }
    }
    console.error('Firebase authentication failed', error);
    return tr('Authentication failed. Please try again.');
  }
}
