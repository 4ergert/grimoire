import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';

import { AccountDialog } from './account-dialog';

describe('AccountDialog', () => {
  let component: AccountDialog;
  let fixture: ComponentFixture<AccountDialog>;
  let dialog: HTMLDialogElement;
  let deletion: HTMLDetailsElement;
  let password: HTMLInputElement;

  beforeEach(async () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.open = true; }),
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.open = false; }),
    });
    fixture = TestBed.createComponent(AccountDialog);
    component = fixture.componentInstance;
    await fixture.whenStable();
    dialog = fixture.nativeElement.querySelector('dialog');
    deletion = dialog.querySelector('details')!;
    password = dialog.querySelector('#delete-password')!;
    component.open();
    deletion.open = true;
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  });

  it('clears the deletion form when closing', () => {
    expect(component.isOpen()).toBe(true);
    password.value = 'test-password';

    dialog.querySelector<HTMLButtonElement>('dialog > button')!.click();

    expect(dialog.open).toBe(false);
    expect(component.isOpen()).toBe(false);
    expect(password.value).toBe('');
    expect(deletion.open).toBe(false);
  });

  it('toggles the password visibility', async () => {
    const toggle = dialog.querySelector<HTMLButtonElement>('.password_visibility')!;

    expect(password.type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('password');
  });

  it('stays open while deletion is pending', async () => {
    fixture.componentRef.setInput('pending', true);
    await fixture.whenStable();
    const event = new Event('cancel', { cancelable: true });

    dialog.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(true);
  });
});
