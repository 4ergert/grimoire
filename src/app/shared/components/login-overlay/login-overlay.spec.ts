import { ComponentFixture, TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { FirebaseError } from 'firebase/app';
import { afterEach, vi } from 'vitest';
import { provideRouter } from '@angular/router';

import { LoginOverlay } from './login-overlay';
import { Auth, UsernameTakenError } from '../../services/auth';
import { GameLibrary } from '../../services/game-library';
import { I18n } from '../../i18n/i18n';

describe('LoginOverlay', () => {
  let component: LoginOverlay;
  let fixture: ComponentFixture<LoginOverlay>;
  const update = vi.fn();
  const auth = {
    user: signal<{ displayName: string | null; email: string | null; emailVerified?: boolean } | null>(null),
    username: signal<string | null>('Test User'),
    usernameUnavailable: signal(false),
    emailVerified: computed((): boolean => auth.user()?.emailVerified !== false),
    refreshVerification: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    deleteAccount: vi.fn(),
    sendVerificationEmail: vi.fn(),
  };

  beforeEach(async () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) {
        this.open = true;
      }),
    });
    vi.resetAllMocks();
    auth.user.set(null);
    auth.username.set('Test User');
    auth.usernameUnavailable.set(false);
    await TestBed.configureTestingModule({
      imports: [LoginOverlay],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: auth },
        {
          provide: GameLibrary,
          useValue: {
            update,
            list: async () => [
              {
                id: 'folder',
                name: 'Training',
                color: 'b',
                games: [{ id: 'game', name: 'Opening', pgn: '1. e4 e5 *' }],
              },
            ],
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginOverlay);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
    const links: NodeListOf<HTMLAnchorElement> = fixture.nativeElement.querySelectorAll(
      'app-legal-footer .legal_links a',
    );
    expect(Array.from(links, (link) => link.textContent?.trim())).toEqual([
      'Legal notice',
      'Privacy policy',
      'Terms of Use',
    ]);
  });

  it('renders the sign-up form and validation errors in German', async () => {
    TestBed.inject(I18n).setLanguage('de');
    try {
      component.isSignUp.set(true);
      await fixture.whenStable();
      const element: HTMLElement = fixture.nativeElement;
      expect(element.textContent).toContain('Benutzername');
      expect(element.textContent).toContain('Passwort bestätigen');
      expect(element.textContent).toContain('Bitte lies die Nutzungsbedingungen, bevor du dein Konto erstellst.');
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
      expect(element.textContent).toContain('Bitte gib einen Namen ein.');
      expect(element.querySelector('.field_error')?.getAttribute('title')).toBe('Bitte gib einen Namen ein.');
    } finally {
      localStorage.removeItem('grimoire.language');
      TestBed.inject(I18n).setLanguage('en');
      localStorage.removeItem('grimoire.language');
    }
  });

  it('toggles login and confirmation password visibility independently', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    const confirmation = element.querySelector<HTMLInputElement>('#confirm-password')!;
    const toggles = element.querySelectorAll<HTMLButtonElement>('.password_visibility');

    expect(password.type).toBe('password');
    expect(confirmation.type).toBe('password');
    toggles[0].click();
    await fixture.whenStable();
    expect(password.type).toBe('text');
    expect(confirmation.type).toBe('password');
    expect(toggles[0].getAttribute('aria-label')).toBe('Hide password');
    toggles[1].click();
    await fixture.whenStable();
    expect(confirmation.type).toBe('text');
    toggles[0].click();
    await fixture.whenStable();
    expect(password.type).toBe('password');
    expect(confirmation.type).toBe('text');
  });

  it('resends verification emails and displays delivery status', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com', emailVerified: false });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const resend = Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Resend verification email')!;
    resend.click();
    await fixture.whenStable();
    expect(auth.sendVerificationEmail).toHaveBeenCalledOnce();
    expect(element.textContent).toContain('Verification email sent.');
    expect(component.pending()).toBe(false);
  });

  it('blocks unverified access until checking the confirmation succeeds', async () => {
    const user = { displayName: 'Test User', email: 'test@example.com', emailVerified: false };
    auth.user.set(user);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).not.toContain('Stockfish');
    component.startPlaying(true);
    component.openLibrary();
    component.openSavedGame({ folderId: 'folder', gameId: 'game', pgn: '1. e4 *' });
    component.startTraining({ id: 'folder', name: 'Training', color: 'w', games: [] });
    expect(component.isPlaying()).toBe(false);
    expect(component.libraryOpen()).toBe(false);
    expect(component.error()).toContain('Please verify');
    auth.refreshVerification.mockResolvedValueOnce(false);
    await component.checkVerification();
    expect(component.verificationNotice()).toContain('not verified yet');
    auth.refreshVerification.mockImplementationOnce(async () => {
      auth.user.set({ ...user, emailVerified: true });
      return true;
    });
    const check = Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'I have verified')!;
    check.click();
    await fixture.whenStable();
    expect(element.textContent).toContain('Stockfish');
    expect(element.textContent).not.toContain('I have verified');
    component.startPlaying(true);
    expect(component.isPlaying()).toBe(true);
  });

  it('reports verification check failures without unlocking the application', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    auth.user.set({ displayName: 'Test User', email: 'test@example.com', emailVerified: false });
    auth.refreshVerification.mockRejectedValueOnce(new Error('Offline'));
    await component.checkVerification();
    expect(component.error()).toContain('Verification could not be checked');
    expect(component.pending()).toBe(false);
    expect(auth.emailVerified()).toBe(false);
  });

  it('reports verification delivery errors without discarding the account', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.sendVerificationEmail.mockRejectedValue(new FirebaseError('auth/too-many-requests', 'Limit'));
    await component.resendVerificationEmail();
    expect(component.error()).toContain('Too many requests');
    expect(component.verificationNotice()).toBe('');
    expect(auth.user()).not.toBeNull();
    expect(component.pending()).toBe(false);
  });

  it('confirms account deletion with a password and returns to login', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.deleteAccount.mockImplementation(async () => auth.user.set(null));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const details = element.querySelector<HTMLDetailsElement>('.account-deletion')!;
    details.open = true;
    const form = details.querySelector<HTMLFormElement>('form')!;
    const password = form.querySelector<HTMLInputElement>('#delete-password')!;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(auth.deleteAccount).not.toHaveBeenCalled();
    password.value = 'current-password';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(password.value).toBe('');
    await fixture.whenStable();
    expect(auth.deleteAccount).toHaveBeenCalledWith('current-password');
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('#email')).not.toBeNull();
    expect(component.pending()).toBe(false);
  });

  it('allows cancelling account deletion without changing data', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const details: HTMLDetailsElement = fixture.nativeElement.querySelector('.account-deletion');
    details.open = true;
    const password = details.querySelector<HTMLInputElement>('#delete-password')!;
    password.value = 'current-password';
    details.querySelector<HTMLButtonElement>('button[type="button"]:not(.password_visibility)')!.click();
    expect(password.value).toBe('');
    expect(details.open).toBe(false);
    expect(auth.deleteAccount).not.toHaveBeenCalled();
  });

  it('reports an incorrect deletion password and prevents duplicate submissions', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.deleteAccount.mockRejectedValue(new FirebaseError('auth/invalid-credential', 'Invalid'));
    component.pending.set(true);
    await component.deleteAccount('wrong');
    expect(auth.deleteAccount).not.toHaveBeenCalled();
    component.pending.set(false);
    await component.deleteAccount('wrong');
    await fixture.whenStable();
    expect(component.error()).toContain('The password is incorrect');
    expect(component.pending()).toBe(false);
    expect(fixture.nativeElement.querySelector('.auth_error')?.textContent)
      .toContain('Your account was not deleted');
    expect(auth.user()).not.toBeNull();
  });

  it('lets guests play only against Stockfish and return to login', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    await click('guest');
    expect(auth.user()).toBeNull();
    expect(auth.login).not.toHaveBeenCalled();
    expect(auth.register).not.toHaveBeenCalled();
    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.textContent).toContain('Play as White');
    await click('Play as White');
    expect(element.querySelector('.save_button')).toBeNull();
    expect(element.textContent).not.toContain('Log Out');
    expect(element.textContent).toContain('New game');
    await click('New game');
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('.save_button')).toBeNull();
    await click('Main Menu');
    expect(element.querySelector('app-play-ground')).toBeNull();
    expect(element.querySelector('form')).not.toBeNull();
    await click('guest');
    expect(element.textContent).toContain('Play as Black');
    await click('Back');
    expect(element.querySelector('form')).not.toBeNull();
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('disables guest access while authentication is pending', async () => {
    component.pending.set(true);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const guest = Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'guest')!;
    expect(guest.disabled).toBe(true);
    guest.click();
    expect(component.guest()).toBe(false);
  });

  it('should expose computer play only through the dedicated main menu action', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    await click('Create');
    expect(component.computerGame()).toBe(false);
    expect(element.textContent).not.toContain('Play as White');
    await click('Main Menu');
    await click('Stockfish');
    expect(component.computerGame()).toBe(true);
    expect(element.textContent).toContain('Play as White');
    expect(element.textContent).toContain('Play as Black');
    await click('Play as White');
    expect(element.querySelector('dialog')).toBeNull();
    await click('New game');
    expect(component.computerGame()).toBe(true);
    await click('Main Menu');
    await click('Create');
    expect(component.computerGame()).toBe(false);
    expect(element.textContent).not.toContain('Play as Black');
  });
  it('should open a saved game from the menu and return from replay', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const libraryButton = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Repertoire',
    )!;
    libraryButton.click();
    await fixture.whenStable();
    expect(element.querySelector('summary')?.textContent).toContain('Training');
    element.querySelector<HTMLButtonElement>('app-game-library li button')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.querySelector('nav[aria-label="Move navigation"]')).not.toBeNull();
    const menuButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('app-play-ground button'),
    ).find((button) => button.textContent?.trim() === 'Main Menu')!;
    menuButton.click();
    await fixture.whenStable();
    expect(element.querySelector('app-menu-overlay')).not.toBeNull();
  });

  it('should start Create from a repertoire folder like the main menu does', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Repertoire')!
      .click();
    await fixture.whenStable();
    expect(element.querySelector('app-game-library')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('app-game-library .create_game_button')!.click();
    await fixture.whenStable();

    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.querySelector('app-play-ground')).not.toBeNull();
    expect(component.isPlaying()).toBe(true);
    expect(component.computerGame()).toBe(false);
    expect(element.querySelector('.move-history')).not.toBeNull();
  });

  it('should preserve the game and selection when returning from the save library', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    await click('Create');
    element.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-square="e4"]')!.click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-square="e7"]')!.click();
    await fixture.whenStable();
    const playground = element.querySelector('app-play-ground');
    await click('Save to repertoire');
    expect(element.querySelector('app-game-library #game-name')).not.toBeNull();
    expect(component.savePgn()).toContain('1. e4');
    await click('Back');
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('[aria-label="e4 White Pawn"]')).not.toBeNull();
    expect(element.querySelector('[data-square="e7"]')?.classList.contains('selected')).toBe(true);
    expect(element.querySelector('.move-history')?.textContent).toContain('e4');
  });

  it('adds a variation to a saved game and writes it back', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    component.openSavedGame({ folderId: 'folder', gameId: 'game', pgn: '1. e4 e5 *' });
    await fixture.whenStable();
    expect(element.querySelector<HTMLButtonElement>('.update_button')!.disabled).toBe(true);

    await click('[data-square="d2"]');
    await click('[data-square="d4"]');
    await click('.update_button');

    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0].slice(0, 2)).toEqual(['folder', 'game']);
    expect(update.mock.calls[0][2]).toContain('1. e4 (1. d4) 1... e5 *');
    const button = element.querySelector<HTMLButtonElement>('.update_button')!;
    expect(button.textContent?.trim()).toBe('Saved');
    expect(element.querySelector('[aria-label="d4 White Pawn"]')).not.toBeNull();
  });

  it('starts training directly from the repertoire list on the home page', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('app-repertoire-overview .practise')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.textContent).toContain('Playing Black');
  });

  it('should launch folder training from the menu, play Black and return to normal play', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    await click('Repertoire');
    element.querySelector<HTMLElement>('app-game-library summary .summary-row p')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.querySelector('.move-history')).toBeNull();
    expect(element.textContent).toContain('Playing Black');
    expect(element.querySelector('[aria-label="e4 White Pawn"]')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('[aria-label="e7 Black Pawn"]')!.click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[aria-label="e5"]')!.click();
    await fixture.whenStable();
    expect(element.textContent).toContain('Round complete!');
    await click('Main Menu');
    await click('Create');
    expect(element.querySelector('.training-panel')).toBeNull();
    expect(element.querySelector('.move-history')).not.toBeNull();
    expect(element.querySelector('[aria-label="e2 White Pawn"]')).not.toBeNull();
  });

  it('shows legal links in the login, sign-up and menu windows but not during a game', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const expectMenuLinks = () => {
      expect(element.querySelector('app-menu-overlay app-legal-footer')).not.toBeNull();
    };
    const expectLinks = () => {
      expect(element.querySelector('app-legal-footer a[href="/impressum"]')).not.toBeNull();
      expect(element.querySelector('app-legal-footer a[href="/datenschutz"]')).not.toBeNull();
      expect(element.querySelector('app-legal-footer a[href="/nutzungsbedingungen"]')).not.toBeNull();
    };
    expectLinks();
    component.isSignUp.set(true);
    await fixture.whenStable();
    expectLinks();
    expect(element.querySelector('form a[href="/nutzungsbedingungen"]')).not.toBeNull();
    component.startGuest();
    await fixture.whenStable();
    expect(element.querySelector('app-legal-footer')).toBeNull();
    component.leaveGuest();
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    expectMenuLinks();
    component.startPlaying(true);
    await fixture.whenStable();
    expect(element.querySelector('app-legal-footer')).toBeNull();
  });

  it('should open and close the about dialog from the login form', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const aboutButton = element.querySelector<HTMLButtonElement>('.about_button')!;

    expect(aboutButton.textContent?.trim()).toBe('About');
    expect(aboutButton.previousElementSibling?.classList).toContain('guest_button');
    expect(element.querySelector('app-about-dialog')).toBeNull();

    aboutButton.click();
    await fixture.whenStable();
    expect(element.querySelector('app-about-dialog dialog')?.textContent).toContain(
      'browser-based chess app',
    );

    element.querySelector<HTMLButtonElement>('app-about-dialog button')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-about-dialog')).toBeNull();
  });

  it('should show the login form initially', () => {
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('#name')).toBeNull();
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('#confirm-password')).toBeNull();
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Log In');
    expect(element.querySelector('#password')?.getAttribute('autocomplete')).toBe(
      'current-password',
    );
  });

  it('should preserve the mounted board while the library hides it', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    component.startPlaying(true);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const playground = element.querySelector('app-play-ground');

    component.openLibrary('1. e4 *');
    await fixture.whenStable();
    expect(element.querySelector('.game-container')?.hasAttribute('hidden')).toBe(true);
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('#game-name')).not.toBeNull();

    component.libraryOpen.set(false);
    await fixture.whenStable();
    expect(element.querySelector('.game-container')?.hasAttribute('hidden')).toBe(false);
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('app-game-library')).toBeNull();
  });

  it('should switch to sign up and back without keeping entered credentials', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const email = element.querySelector<HTMLInputElement>('#email')!;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    const toggle = element.querySelector<HTMLButtonElement>('.auth_switch')!;
    email.value = 'test@example.com';
    password.value = 'test-password';

    toggle.click();
    await fixture.whenStable();

    expect(element.querySelector('#name')).not.toBeNull();
    expect(element.querySelector('#confirm-password')).not.toBeNull();
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Sign Up');
    expect(password.autocomplete).toBe('new-password');
    expect(email.value).toBe('');
    expect(password.value).toBe('');

    toggle.click();
    await fixture.whenStable();

    expect(element.querySelector('#name')).toBeNull();
    expect(element.querySelector('#confirm-password')).toBeNull();
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Log In');
    expect(password.autocomplete).toBe('current-password');
  });

  function fillForm(signUp = false): HTMLFormElement {
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLInputElement>('#email')!.value = 'test@example.com';
    element.querySelector<HTMLInputElement>('#password')!.value = 'test-password';
    if (signUp) {
      element.querySelector<HTMLInputElement>('#name')!.value = ' TestUser ';
      element.querySelector<HTMLInputElement>('#confirm-password')!.value = 'test-password';
      element.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    }
    return element.querySelector('form')!;
  }

  it('shows inline login errors and removes them as fields are corrected', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const form = element.querySelector<HTMLFormElement>('form')!;
    const email = element.querySelector<HTMLInputElement>('#email')!;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    expect(form.noValidate).toBe(true);

    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(auth.login).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector('#email-error')?.textContent).toContain('enter your email');
    expect(element.querySelector('#password-error')?.textContent).toContain('enter your password');

    email.value = 'invalid';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('#email-error')?.textContent).toContain('valid email');
    email.value = 'test@example.com';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    password.value = '123';
    password.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelectorAll('.field_error')).toHaveLength(0);
    expect(email.hasAttribute('aria-invalid')).toBe(false);
    expect(password.hasAttribute('aria-describedby')).toBe(false);
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(auth.login).toHaveBeenCalledWith('test@example.com', '123');
  });

  it('validates sign-up fields, updates matching passwords and clears errors on mode switch', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const form = element.querySelector<HTMLFormElement>('form')!;
    const name = element.querySelector<HTMLInputElement>('#name')!;
    const email = element.querySelector<HTMLInputElement>('#email')!;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    const confirm = element.querySelector<HTMLInputElement>('#confirm-password')!;
    element.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    name.value = '   ';
    email.value = 'test@example.com';
    password.value = '12345';
    confirm.value = 'different';
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(auth.register).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(name);
    expect(element.querySelector('#name-error')?.textContent).toContain('enter a name');
    expect(element.querySelector('#password-error')?.textContent).toContain('8 characters');
    expect(element.querySelector('#confirm-password-error')?.textContent).toContain('do not match');

    name.value = ' Test ';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    password.value = '1234567';
    password.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('#password-error')?.textContent).toContain('8 characters');
    password.value = '12345678';
    password.dispatchEvent(new Event('input', { bubbles: true }));
    confirm.value = '12345678';
    confirm.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelectorAll('.field_error')).toHaveLength(0);
    confirm.value = '';
    confirm.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('#confirm-password-error')?.textContent).toContain('confirm');
    element.querySelector<HTMLButtonElement>('.auth_switch')!.click();
    await fixture.whenStable();
    expect(element.querySelectorAll('.field_error')).toHaveLength(0);
    expect(element.querySelector('#confirm-password')).toBeNull();
  });

  it('enforces four trimmed name characters and a 42-character maximum on registration', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    const name = form.querySelector<HTMLInputElement>('#name')!;
    const email = form.querySelector<HTMLInputElement>('#email')!;
    const password = form.querySelector<HTMLInputElement>('#password')!;
    const confirmation = form.querySelector<HTMLInputElement>('#confirm-password')!;
    expect(
      Array.from(
        form.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])'),
        (input) => input.maxLength,
      ),
    ).toEqual([42, 42, 42, 42]);

    name.value = ' abc ';
    await component.submit(new Event('submit'), form);
    expect(component.fieldErrors().name).toContain('at least 4');
    expect(auth.register).not.toHaveBeenCalled();

    name.value = ' abcd ';
    const maxLengthEmail = `${'a'.repeat(30)}@example.com`;
    email.value = maxLengthEmail;
    password.value = 'a'.repeat(42);
    confirmation.value = password.value;
    await component.submit(new Event('submit'), form);
    expect(auth.register).toHaveBeenCalledWith('abcd', maxLengthEmail, 'a'.repeat(42));

    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    name.value = 'a'.repeat(43);
    email.value = `${'a'.repeat(31)}@example.com`;
    password.value = 'a'.repeat(43);
    confirmation.value = password.value;
    auth.register.mockClear();
    await component.submit(new Event('submit'), form);
    expect(auth.register).not.toHaveBeenCalled();
    expect(Object.keys(component.fieldErrors()).sort()).toEqual(['confirm-password', 'email', 'name', 'password']);
    expect(Object.values(component.fieldErrors()).every((message) => message.includes('42'))).toBe(true);
  });

  it('enforces the 42-character limit on login too', async () => {
    const form = fillForm();
    const email = form.querySelector<HTMLInputElement>('#email')!;
    const password = form.querySelector<HTMLInputElement>('#password')!;
    expect([email.maxLength, password.maxLength]).toEqual([42, 42]);
    email.value = `${'a'.repeat(31)}@example.com`;
    password.value = 'a'.repeat(43);
    await component.submit(new Event('submit'), form);
    expect(auth.login).not.toHaveBeenCalled();
    expect(component.fieldErrors().email).toContain('42');
    expect(component.fieldErrors().password).toContain('42');
  });

  it('should submit credentials to Firebase Auth and clear the form', async () => {
    const form = fillForm();

    await component.submit(new Event('submit', { cancelable: true }), form);

    expect(auth.login).toHaveBeenCalledWith('test@example.com', 'test-password');
    expect(auth.register).not.toHaveBeenCalled();
    expect(form.querySelector<HTMLInputElement>('#password')!.value).toBe('');
    expect(component.pending()).toBe(false);
  });

  it('should register the username and reject mismatched passwords', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    form.querySelector<HTMLInputElement>('#confirm-password')!.value = 'different-password';

    await component.submit(new Event('submit'), form);

    expect(auth.register).not.toHaveBeenCalled();
    expect(component.fieldErrors()['confirm-password']).toBe('The passwords do not match.');

    form.querySelector<HTMLInputElement>('#confirm-password')!.value = 'test-password';
    await component.submit(new Event('submit'), form);

    expect(auth.register).toHaveBeenCalledWith('TestUser', 'test@example.com', 'test-password');
    expect(component.error()).toBe('');
  });

  it('requires explicit acceptance of the Terms of Use before registration', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = false;

    await component.submit(new Event('submit'), form);

    expect(auth.register).not.toHaveBeenCalled();
    expect(component.fieldErrors().terms).toContain('must accept the Terms of Use');
    expect(document.activeElement).toBe(form.querySelector('#accept-terms'));

    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    await component.submit(new Event('submit'), form);

    expect(auth.register).toHaveBeenCalledWith('TestUser', 'test@example.com', 'test-password');
  });

  it('allows single spaces in usernames and shows an occupied name under its field', async () => {
    component.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    const name = form.querySelector<HTMLInputElement>('#name')!;
    name.value = 'Test-User';
    await component.submit(new Event('submit'), form);
    expect(component.fieldErrors().name).toContain('single spaces');
    expect(auth.register).not.toHaveBeenCalled();

    name.value = '  Test   User  ';
    auth.register.mockRejectedValueOnce(new UsernameTakenError());
    await component.submit(new Event('submit'), form);
    await fixture.whenStable();
    expect(auth.register).toHaveBeenCalledWith('Test User', 'test@example.com', 'test-password');
    expect(component.fieldErrors().name).toContain('already in use');
    expect(document.activeElement).toBe(name);
  });

  it('shows the reserved profile name rather than the Auth display name', async () => {
    auth.user.set({ displayName: 'UntrustedName', email: 'test@example.com' });
    auth.username.set('ReservedName');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[role="status"]')?.textContent).toContain('ReservedName');
    expect(element.textContent).not.toContain('UntrustedName');
  });

  it('reports a profile read failure', async () => {
    auth.user.set({ displayName: 'UntrustedName', email: 'test@example.com' });
    auth.usernameUnavailable.set(true);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('username could not be loaded');
  });

  it('should report invalid credentials and allow another attempt', async () => {
    auth.login.mockRejectedValue(
      new FirebaseError('auth/invalid-credential', 'Invalid credentials'),
    );
    const form = fillForm();

    await component.submit(new Event('submit'), form);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'The email or password is incorrect.',
    );
    expect(component.pending()).toBe(false);
  });

  it('should prevent duplicate submissions while waiting', async () => {
    let finish!: () => void;
    auth.login.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const form = fillForm();
    const first = component.submit(new Event('submit'), form);

    await fixture.whenStable();
    expect(form.querySelector('fieldset')!.disabled).toBe(true);
    await component.submit(new Event('submit'), form);
    expect(auth.login).toHaveBeenCalledTimes(1);

    finish();
    await first;
    expect(component.pending()).toBe(false);
  });

  it('should report logout failures', async () => {
    auth.logout.mockRejectedValue(new FirebaseError('auth/network-request-failed', 'Offline'));

    await component.logout();

    expect(component.error()).toContain('Connection failed');
    expect(component.pending()).toBe(false);
  });

  it('should display the restored session and log out', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.logout.mockImplementation(async () => auth.user.set(null));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('[role="status"]')?.textContent).toContain('Test User');
    expect(element.querySelector('app-menu-overlay')).not.toBeNull();
    expect(element.querySelector('#email')).toBeNull();
    Array.from(element.querySelectorAll<HTMLButtonElement>('app-menu-overlay button')).find(
      (button) => button.textContent?.trim() === 'Log Out',
    )!.click();
    await fixture.whenStable();

    expect(auth.logout).toHaveBeenCalledOnce();
    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('form')).not.toBeNull();
  });

  it('should show the menu after login and retain it if logout fails', async () => {
    const form = fillForm();
    auth.login.mockImplementation(async () => {
      auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    });
    await component.submit(new Event('submit'), form);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('app-menu-overlay')).not.toBeNull();
    expect(element.querySelector('#email')).toBeNull();

    auth.logout.mockRejectedValue(new FirebaseError('auth/network-request-failed', 'Offline'));
    Array.from(element.querySelectorAll<HTMLButtonElement>('app-menu-overlay button')).find(
      (button) => button.textContent?.trim() === 'Log Out',
    )!.click();
    await fixture.whenStable();

    expect(element.querySelector('app-menu-overlay')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Connection failed');
  });

  it('should replace the menu with a playground and log out through its burger menu', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    Array.from(element.querySelectorAll<HTMLButtonElement>('app-menu-overlay button')).find(
      (button) => button.textContent?.trim() === 'Create',
    )!.click();
    await fixture.whenStable();

    expect(element.querySelector('app-menu-overlay')).toBeNull();
    expect(element.querySelector('app-play-ground')).not.toBeNull();
    const menu = element.querySelector<HTMLDetailsElement>('app-game-controls details')!;
    expect(menu.open).toBe(false);
    menu.querySelector('summary')!.click();
    expect(menu.open).toBe(true);

    auth.logout.mockImplementation(async () => auth.user.set(null));
    const logout = Array.from(menu.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Log Out',
    )!;
    logout.click();
    await fixture.whenStable();

    expect(auth.logout).toHaveBeenCalledOnce();
    expect(element.querySelector('app-play-ground')).toBeNull();
    expect(element.querySelector('form')).not.toBeNull();
  });
});
