import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';

import { AccountSettings } from './account-settings';
import { Workspace } from '../../../core/services/workspace';

describe('AccountSettings', () => {
  const workspace = { pending: signal(false), deleteAccount: vi.fn() };
  let fixture: ComponentFixture<AccountSettings>;
  let form: HTMLFormElement;
  let password: HTMLInputElement;

  beforeEach(async () => {
    vi.resetAllMocks();
    workspace.pending.set(false);
    TestBed.configureTestingModule({ providers: [{ provide: Workspace, useValue: workspace }] });
    fixture = TestBed.createComponent(AccountSettings);
    await fixture.whenStable();
    form = fixture.nativeElement.querySelector('form');
    password = form.querySelector('#delete-password')!;
  });

  const submit = () => form.dispatchEvent(new Event('submit', { cancelable: true }));

  it('deletes the account with the entered password and clears the form', () => {
    submit();
    expect(workspace.deleteAccount).not.toHaveBeenCalled();

    password.value = 'test-password';
    submit();

    expect(workspace.deleteAccount).toHaveBeenCalledExactlyOnceWith('test-password');
    expect(password.value).toBe('');
  });

  it('toggles the password visibility', async () => {
    const toggle = form.querySelector<HTMLButtonElement>('.password_visibility')!;

    expect(password.type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('password');
  });

  it('ignores a submit while a request is pending', () => {
    workspace.pending.set(true);
    password.value = 'test-password';

    submit();

    expect(workspace.deleteAccount).not.toHaveBeenCalled();
    expect(password.value).toBe('test-password');
  });
});
