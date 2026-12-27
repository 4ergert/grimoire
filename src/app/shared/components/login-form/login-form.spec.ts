import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { Credentials, LoginForm } from './login-form';

describe('LoginForm', () => {
  let component: LoginForm;
  let fixture: ComponentFixture<LoginForm>;
  let form: HTMLFormElement;
  const submitted = vi.fn<(credentials: Credentials) => void>();

  async function render(signUp: boolean): Promise<void> {
    fixture.componentRef.setInput('signUp', signUp);
    await fixture.whenStable();
    form = fixture.nativeElement.querySelector('form');
  }

  const input = (id: string) => form.querySelector<HTMLInputElement>(`#${id}`)!;
  const submit = () => component.submit(new Event('submit'), form);

  beforeEach(async () => {
    submitted.mockReset();
    await TestBed.configureTestingModule({
      imports: [LoginForm],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginForm);
    component = fixture.componentInstance;
    component.submitted.subscribe(submitted);
  });

  it('enforces four trimmed name characters and a 42-character maximum on registration', async () => {
    await render(true);
    expect(
      Array.from(
        form.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])'),
        (field) => field.maxLength,
      ),
    ).toEqual([42, 42, 42, 42]);
    input('accept-terms').checked = true;
    const maxLengthEmail = `${'a'.repeat(30)}@example.com`;
    input('name').value = ' abc ';
    input('email').value = maxLengthEmail;
    input('password').value = input('confirm-password').value = 'a'.repeat(42);

    submit();
    expect(component.fieldErrors().name).toContain('at least 4');
    expect(submitted).not.toHaveBeenCalled();

    input('name').value = ' abcd ';
    submit();
    expect(submitted).toHaveBeenCalledExactlyOnceWith({
      name: 'abcd',
      email: maxLengthEmail,
      password: 'a'.repeat(42),
    });

    input('name').value = 'a'.repeat(43);
    input('email').value = `${'a'.repeat(31)}@example.com`;
    input('password').value = input('confirm-password').value = 'a'.repeat(43);
    submit();
    expect(submitted).toHaveBeenCalledOnce();
    expect(Object.keys(component.fieldErrors()).sort()).toEqual(['confirm-password', 'email', 'name', 'password']);
    expect(Object.values(component.fieldErrors()).every((message) => message.includes('42'))).toBe(true);
  });

  it('enforces the 42-character limit on login too', async () => {
    await render(false);
    expect([input('email').maxLength, input('password').maxLength]).toEqual([42, 42]);
    input('email').value = `${'a'.repeat(31)}@example.com`;
    input('password').value = 'a'.repeat(43);

    submit();

    expect(submitted).not.toHaveBeenCalled();
    expect(component.fieldErrors().email).toContain('42');
    expect(component.fieldErrors().password).toContain('42');
  });
});
