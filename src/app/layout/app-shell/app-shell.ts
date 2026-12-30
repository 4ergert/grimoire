import { Component, inject, signal, viewChild } from '@angular/core';
import { Auth } from '../../core/auth/auth';
import { UsernameTakenError } from '../../core/auth/session';
import { Workspace, authErrorMessage } from '../../core/services/workspace';
import { AppLayout } from '../app-layout/app-layout';
import { PlayGround } from '../../features/board/play-ground/play-ground';
import { Credentials, LoginForm } from '../../features/auth/login-form/login-form';
import { tr } from '../../core/i18n/i18n';

/** Root view that switches between sign-in, guest mode and the signed-in app. */
@Component({
  selector: 'app-shell',
  imports: [AppLayout, PlayGround, LoginForm],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
})
export class AppShell {
  readonly auth = inject(Auth);
  readonly workspace = inject(Workspace);
  private readonly loginForm = viewChild(LoginForm);
  /** Error for the username field of the login form; empty for none. */
  readonly nameTaken = signal('');
  /** Whether the user continues without an account. */
  readonly guest = signal(false);

  /** Removes the errors shown on the login form. */
  clearFormErrors(): void {
    this.workspace.error.set('');
    this.nameTaken.set('');
  }

  startGuest(): void {
    this.clearFormErrors();
    this.guest.set(true);
  }

  leaveGuest(): void {
    this.guest.set(false);
  }

  /**
   * Logs in or registers with the input of the login form, depending on the mode; ignored while a
   * request is pending. A taken username is shown at the name field instead of as general error.
   */
  async authenticate({ name, email, password }: Credentials): Promise<void> {
    const { pending, error: generalError, verificationNotice, isSignUp } = this.workspace;
    if (pending()) return;
    this.clearFormErrors();
    verificationNotice.set('');
    pending.set(true);
    try {
      if (isSignUp()) {
        await this.auth.register(name, email, password);
        verificationNotice.set(tr('Verification email sent. Please check your inbox and spam folder.'));
      } else {
        await this.auth.login(email, password);
      }
      this.loginForm()?.reset();
    } catch (error) {
      if (error instanceof UsernameTakenError) this.nameTaken.set(error.message);
      else generalError.set(authErrorMessage(error));
    } finally {
      pending.set(false);
    }
  }
}
