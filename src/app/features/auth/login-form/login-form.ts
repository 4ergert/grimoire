import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomButton } from '../../../shared/button/button';
import { LegalFooter } from '../../../shared/legal-footer/legal-footer';
import { LanguageSwitcher } from '../../../shared/language-switcher/language-switcher';
import { AboutDialog } from '../../../shared/about-dialog/about-dialog';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { tr } from '../../../core/i18n/i18n';

type AuthField = 'name' | 'email' | 'password' | 'confirm-password' | 'terms';
type FieldErrors = Partial<Record<AuthField, string>>;
const MAX_AUTH_FIELD_LENGTH = 42;
const MIN_NAME_LENGTH = 4;
const MIN_PASSWORD_LENGTH = 8;

/** Validated input of the form; `name` is only filled when signing up. */
export interface Credentials {
  name: string;
  email: string;
  password: string;
}

/**
 * Sign-in and registration form with client-side validation. It holds no auth logic and reports
 * valid input through {@link LoginForm.submitted}. The mode, pending flag and server errors are
 * passed in, because the form is destroyed while Firebase signs in a new account.
 */
@Component({
  selector: 'app-login-form',
  imports: [RouterLink, CustomButton, LegalFooter, LanguageSwitcher, AboutDialog, TranslatePipe],
  templateUrl: './login-form.html',
  styleUrl: './login-form.scss',
})
export class LoginForm {
  /** Whether the form registers a new account instead of signing in. */
  readonly signUp = model(false);
  /** Whether an auth request is in flight; disables the form. */
  readonly pending = input(false);
  /** General error message to display (translated by the template); empty for none. */
  readonly error = input('');
  /** Error for the username field reported by the server; empty for none. */
  readonly nameTaken = input('');
  /** Emits the input once it passed validation. */
  readonly submitted = output<Credentials>();
  /** Emits when the user changes something, so that shown server errors are outdated. */
  readonly edited = output<void>();
  /** Emits when the user continues without an account. */
  readonly guest = output<void>();

  readonly passwordVisible = signal(false);
  readonly confirmationPasswordVisible = signal(false);
  readonly aboutOpen = signal(false);
  /** Validation messages per form field; filled only after the first submit attempt. */
  readonly fieldErrors = signal<FieldErrors>({});
  readonly nameError = computed(() => this.fieldErrors().name || this.nameTaken());
  private validationAttempted = false;
  private readonly form = viewChild.required<ElementRef<HTMLFormElement>>('authForm');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  constructor() {
    // After rendering, so that the field is no longer disabled by the pending request.
    afterRenderEffect(() => {
      if (this.nameTaken() && !this.pending()) this.nameInput()?.nativeElement.focus();
    });
  }

  /** Clears the fields and their validation messages. */
  reset(): void {
    this.form().nativeElement.reset();
    this.resetValidation();
  }

  /** Toggles between sign-in and registration, clearing the form, errors and password visibility. */
  switchAuthMode(): void {
    this.reset();
    this.edited.emit();
    this.passwordVisible.set(false);
    this.confirmationPasswordVisible.set(false);
    this.signUp.update((value) => !value);
  }

  private resetValidation(): void {
    this.validationAttempted = false;
    this.fieldErrors.set({});
  }

  /** Marks server errors as outdated and, once a submit was attempted, re-validates the fields live. */
  validateOnInput(form: HTMLFormElement): void {
    this.edited.emit();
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

    if (this.signUp()) {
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
    else if (this.signUp() && password.length < MIN_PASSWORD_LENGTH) {
      errors.password = tr('Please enter at least 8 characters.');
    }
    if (this.signUp()) {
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
   * Validates the form and reports valid input. Ignored while a request is pending.
   * On invalid input the first invalid field is focused.
   */
  submit(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    if (this.pending()) return;
    this.edited.emit();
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
    this.submitted.emit({
      name: String(data.get('name') ?? '').trim().replace(/\s+/g, ' '),
      email: String(data.get('email') ?? '').trim(),
      password: String(data.get('password') ?? ''),
    });
  }
}
