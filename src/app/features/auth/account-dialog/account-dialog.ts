import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { CustomButton } from '../../../shared/button/button';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

/** Account settings dialog with account deletion. It only reports the confirmed password. */
@Component({
  selector: 'app-account-dialog',
  imports: [CustomButton, TranslatePipe],
  templateUrl: './account-dialog.html',
  styleUrl: './account-dialog.scss',
})
export class AccountDialog {
  /** True while a parent-driven operation runs; disables the controls and keeps the dialog open. */
  readonly pending = input(false);
  /** Error message to display (translated by the template); empty for none. */
  readonly error = input('');
  /** Emits the entered current password when the user confirms account deletion. */
  readonly deleteAccount = output<string>();
  readonly isOpen = signal(false);
  /** Whether the deletion password field is shown as plain text. */
  readonly deletionPasswordVisible = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.dialog().nativeElement.showModal();
    this.isOpen.set(true);
  }

  /**
   * Closes the dialog and resets its deletion form and state.
   * Does nothing while an operation is pending.
   */
  close(form: HTMLFormElement, deletion: HTMLDetailsElement): void {
    if (this.pending()) return;
    form.reset();
    deletion.open = false;
    this.deletionPasswordVisible.set(false);
    this.dialog().nativeElement.close();
    this.isOpen.set(false);
  }

  /**
   * Submit handler for the deletion form: validates it, then emits {@link deleteAccount}
   * with the entered password and clears the form. Ignored while pending or when invalid.
   */
  confirmDeletion(event: Event, form: HTMLFormElement, password: HTMLInputElement): void {
    event.preventDefault();
    if (this.pending() || !form.reportValidity()) return;
    const value = password.value;
    form.reset();
    this.deletionPasswordVisible.set(false);
    this.deleteAccount.emit(value);
  }
}
