import { Component, inject, signal } from '@angular/core';
import { CustomButton } from '../../../shared/button/button';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { Workspace } from '../../../core/services/workspace';

/** Settings page of the account, with account deletion. */
@Component({
  selector: 'app-account-settings',
  imports: [CustomButton, TranslatePipe],
  templateUrl: './account-settings.html',
  styleUrl: './account-settings.scss',
})
export class AccountSettings {
  readonly workspace = inject(Workspace);
  /** Whether the deletion password field is shown as plain text. */
  readonly deletionPasswordVisible = signal(false);

  /**
   * Submit handler for the deletion form: validates it, then deletes the account with the
   * entered password and clears the form. Ignored while a request is pending or when invalid.
   */
  confirmDeletion(event: Event, form: HTMLFormElement, password: HTMLInputElement): void {
    event.preventDefault();
    if (this.workspace.pending() || !form.reportValidity()) return;
    const value = password.value;
    form.reset();
    this.deletionPasswordVisible.set(false);
    this.workspace.deleteAccount(value);
  }
}
