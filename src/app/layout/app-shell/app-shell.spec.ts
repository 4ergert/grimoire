import { ComponentFixture, TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { afterEach, vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { AppShell } from './app-shell';
import { PlayGround } from '../../features/board/play-ground/play-ground';
import { appPages } from '../../app-pages.routes';
import { Auth } from '../../core/auth/auth';
import { UsernameTakenError } from '../../core/auth/session';
import { AppError } from '../../core/app-error';
import { Workspace } from '../../core/services/workspace';
import { GameLibrary } from '../../core/library/game-library';
import { I18n } from '../../core/i18n/i18n';

describe('AppShell', () => {
  let component: AppShell;
  let workspace: Workspace;
  let router: Router;
  let fixture: ComponentFixture<AppShell>;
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
    localStorage.setItem('grimoire.startAtHome', 'true');
    auth.user.set(null);
    auth.username.set('Test User');
    auth.usernameUnavailable.set(false);
    await TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [
        provideRouter(appPages),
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

    fixture = TestBed.createComponent(AppShell);
    component = fixture.componentInstance;
    workspace = TestBed.inject(Workspace);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.removeItem('grimoire.startAtHome');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  });

  const button = (label: string, scope = '') =>
    Array.from(fixture.nativeElement.querySelectorAll(`${scope} button, ${scope} a`) as NodeListOf<HTMLElement>)
      .find((element) => element.textContent?.trim() === label)!;

  async function press(label: string, scope = ''): Promise<void> {
    button(label, scope).click();
    await fixture.whenStable();
  }

  const boardVisible = () => fixture.nativeElement.querySelector('.board_view:not([hidden])') !== null;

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
      component.workspace.isSignUp.set(true);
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
    component.workspace.isSignUp.set(true);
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
    expect(workspace.pending()).toBe(false);
  });

  it('blocks unverified access until checking the confirmation succeeds', async () => {
    const user = { displayName: 'Test User', email: 'test@example.com', emailVerified: false };
    auth.user.set(user);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).not.toContain('Stockfish');
    workspace.startEngineGame({ color: 'w', strength: 1 });
    workspace.openLibrary();
    workspace.openSavedGame({ folderId: 'folder', gameId: 'game', pgn: '1. e4 *' });
    workspace.startTraining({ id: 'folder', name: 'Training', color: 'w', games: [] });
    await fixture.whenStable();
    expect(workspace.board()).toBeNull();
    expect(router.url).toBe('/');
    expect(workspace.error()).toContain('Please verify');
    await router.navigateByUrl('/repertoire');
    await fixture.whenStable();
    expect(element.querySelector('app-game-library')).toBeNull();
    auth.refreshVerification.mockResolvedValueOnce(false);
    await workspace.checkVerification();
    expect(workspace.verificationNotice()).toContain('not verified yet');
    auth.refreshVerification.mockImplementationOnce(async () => {
      auth.user.set({ ...user, emailVerified: true });
      return true;
    });
    await router.navigateByUrl('/');
    await press('I have verified');
    expect(element.textContent).toContain('Stockfish');
    expect(element.textContent).not.toContain('I have verified');
    workspace.startEngineGame({ color: 'w', strength: 1 });
    expect(workspace.board()?.engineGame).not.toBeNull();
  });

  it('reports verification check failures without unlocking the application', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    auth.user.set({ displayName: 'Test User', email: 'test@example.com', emailVerified: false });
    auth.refreshVerification.mockRejectedValueOnce(new Error('Offline'));
    await workspace.checkVerification();
    expect(workspace.error()).toContain('Verification could not be checked');
    expect(workspace.pending()).toBe(false);
    expect(auth.emailVerified()).toBe(false);
  });

  it('reports verification delivery errors without discarding the account', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.sendVerificationEmail.mockRejectedValue(new AppError('too-many-requests'));
    await workspace.resendVerificationEmail();
    expect(workspace.error()).toContain('Too many requests');
    expect(workspace.verificationNotice()).toBe('');
    expect(auth.user()).not.toBeNull();
    expect(workspace.pending()).toBe(false);
  });

  it('confirms account deletion with a password and returns to login', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.deleteAccount.mockImplementation(async () => auth.user.set(null));
    await router.navigateByUrl('/settings');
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
    expect(element.querySelector('app-home')).toBeNull();
    expect(element.querySelector('#email')).not.toBeNull();
    expect(workspace.pending()).toBe(false);
  });

  it('allows cancelling account deletion without changing data', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await router.navigateByUrl('/settings');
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
    auth.deleteAccount.mockRejectedValue(new AppError('wrong-credentials'));
    workspace.pending.set(true);
    await workspace.deleteAccount('wrong');
    expect(auth.deleteAccount).not.toHaveBeenCalled();
    workspace.pending.set(false);
    await workspace.deleteAccount('wrong');
    await fixture.whenStable();
    expect(workspace.error()).toContain('The password is incorrect');
    expect(workspace.pending()).toBe(false);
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
    expect(element.querySelector('app-home')).toBeNull();
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.textContent).toContain('Play as White');
    await click('Play as White');
    expect(element.querySelector('.save_button')).toBeNull();
    expect(element.textContent).not.toContain('Log Out');
    expect(element.textContent).toContain('New game');
    await click('New game');
    expect(element.querySelector('app-home')).toBeNull();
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

  it('lets guests practise the example repertoire and return to the board', async () => {
    const element: HTMLElement = fixture.nativeElement;
    await press('guest');
    await press('Practise example');

    expect(element.querySelector('app-training-panel')).not.toBeNull();
    expect(element.querySelector('dialog')).toBeNull();
    expect(element.textContent).toContain('Practice your repertoire');

    await press('Main Menu');
    expect(element.querySelector('app-training-panel')).toBeNull();
    expect(element.textContent).toContain('Play as White');
  });

  it('disables guest access while authentication is pending', async () => {
    workspace.pending.set(true);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const guest = Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'guest')!;
    expect(guest.disabled).toBe(true);
    guest.click();
    expect(component.guest()).toBe(false);
  });

  it('asks for level and side on its own page before showing the board against Stockfish', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    await press('Board', 'nav');
    expect(workspace.board()?.engineGame).toBeNull();
    expect(element.textContent).not.toContain('Play as White');
    await press('Main Menu');

    await press('Stockfish', 'nav');
    expect(router.url).toBe('/engine');
    expect(workspace.board()).toBeNull();
    expect(element.querySelector('dialog')).toBeNull();
    await press('Play as Black');

    expect(router.url).toBe('/play');
    expect(workspace.board()?.engineGame).toEqual({ color: 'b', strength: 1 });
    expect(element.querySelector('app-play-ground dialog')).toBeNull();
    const playground = fixture.debugElement.query(By.directive(PlayGround)).componentInstance as PlayGround;
    expect(playground.playerColor()).toBe('b');
    expect(playground.engineMode()).toBe('opponent');

    playground.chooseNewEngineGame();
    await fixture.whenStable();
    expect(router.url).toBe('/engine');
    expect(workspace.board()).toBeNull();

    await press('Board', 'nav');
    expect(workspace.board()?.engineGame).toBeNull();
    expect(element.textContent).not.toContain('Play as Black');
  });

  it('should open a saved game from the menu and return from replay', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    await press('Repertoire', 'nav');
    expect(router.url).toBe('/repertoire');
    expect(element.querySelector('summary')?.textContent).toContain('Training');
    element.querySelector<HTMLButtonElement>('app-game-library li button')!.click();
    await fixture.whenStable();
    expect(router.url).toBe('/play');
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.querySelector('nav[aria-label="Move navigation"]')).not.toBeNull();
    await press('Main Menu', 'app-play-ground');
    expect(router.url).toBe('/');
    expect(element.querySelector('app-home')).not.toBeNull();
    expect(element.querySelector('app-play-ground')).toBeNull();
  });

  it('should start a free board from a repertoire folder', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    await press('Repertoire', 'nav');
    expect(element.querySelector('app-game-library')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('app-game-library .create_game_button')!.click();
    await fixture.whenStable();

    expect(element.querySelector('app-game-library')).toBeNull();
    expect(boardVisible()).toBe(true);
    expect(workspace.board()?.engineGame).toBeNull();
    expect(element.querySelector('.move-history')).not.toBeNull();
  });

  it('should preserve the game and selection when returning from the save library', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    await press('Board', 'nav');
    await click('[data-square="e2"]');
    await click('[data-square="e4"]');
    await click('[data-square="e7"]');
    const playground = element.querySelector('app-play-ground');
    await press('Save to repertoire');
    expect(element.querySelector('app-game-library #game-name')).not.toBeNull();
    expect(workspace.savePgn()).toContain('1. e4');
    expect(boardVisible()).toBe(false);
    await press('Board', 'nav');
    expect(workspace.savePgn()).toBe('');
    expect(boardVisible()).toBe(true);
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('[aria-label="e4 White Pawn"]')).not.toBeNull();
    expect(element.querySelector('[data-square="e7"]')?.classList.contains('selected')).toBe(true);
    expect(element.querySelector('.move-history')?.textContent).toContain('e4');
  });

  it('closes board dialogs while another page is open, so that it stays usable', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    await press('Board', 'nav');
    await press('Board colors', 'app-play-ground');
    expect(element.querySelector('app-board-colors-dialog')).not.toBeNull();

    // As with the browser's back button.
    await router.navigateByUrl('/');
    await fixture.whenStable();
    expect(element.querySelector('app-board-colors-dialog')).toBeNull();

    await press('Board', 'nav');
    expect(element.querySelector('app-board-colors-dialog')).not.toBeNull();
  });

  it('opens a fresh board when its address is entered directly', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await router.navigateByUrl('/play');
    await fixture.whenStable();

    expect(workspace.board()?.engineGame).toBeNull();
    expect(boardVisible()).toBe(true);
  });

  it('adds a variation to a saved game and writes it back', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    workspace.openSavedGame({ folderId: 'folder', gameId: 'game', pgn: '1. e4 e5 *' });
    await fixture.whenStable();
    expect(element.querySelector<HTMLButtonElement>('.update_button')!.disabled).toBe(true);

    await click('[data-square="d2"]');
    await click('[data-square="d4"]');
    await click('.update_button');

    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0].slice(0, 2)).toEqual(['folder', 'game']);
    expect(update.mock.calls[0][2]).toContain('1. e4 (1. d4) 1... e5 *');
    const saveChanges = element.querySelector<HTMLButtonElement>('.update_button')!;
    expect(saveChanges.textContent?.trim()).toBe('Saved');
    expect(element.querySelector('[aria-label="d4 White Pawn"]')).not.toBeNull();
  });

  it('starts training directly from the repertoire list on the home page', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('app-repertoire-overview .practise')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-home')).toBeNull();
    expect(element.textContent).toContain('Playing Black');
  });

  it('should launch folder training from the menu, play Black and return to normal play', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    await press('Repertoire', 'nav');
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
    // "Board" would return to the training, so leave it first.
    await press('Main Menu', 'app-play-ground');
    await press('Board', 'nav');
    expect(element.querySelector('.training-panel')).toBeNull();
    expect(element.querySelector('.move-history')).not.toBeNull();
    expect(element.querySelector('[aria-label="e2 White Pawn"]')).not.toBeNull();
  });

  it('shows legal links in the login, sign-up and menu windows but not during a game', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const expectLinks = () => {
      expect(element.querySelector('app-legal-footer a[href="/impressum"]')).not.toBeNull();
      expect(element.querySelector('app-legal-footer a[href="/datenschutz"]')).not.toBeNull();
      expect(element.querySelector('app-legal-footer a[href="/nutzungsbedingungen"]')).not.toBeNull();
    };
    expectLinks();
    component.workspace.isSignUp.set(true);
    await fixture.whenStable();
    expectLinks();
    expect(element.querySelector('form a[href="/nutzungsbedingungen"]')).not.toBeNull();
    component.startGuest();
    await fixture.whenStable();
    expect(element.querySelector('app-legal-footer')).toBeNull();
    component.leaveGuest();
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    expectLinks();
    workspace.startEngineGame({ color: 'w', strength: 1 });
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
      'Your spellbook of openings',
    );

    element.querySelector<HTMLButtonElement>('app-about-dialog button')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-about-dialog')).toBeNull();
  });

  it('should show the login form initially', () => {
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('#name')).toBeNull();
    expect(element.querySelector('app-home')).toBeNull();
    expect(element.querySelector('#confirm-password')).toBeNull();
    expect(element.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Log In');
    expect(element.querySelector('#password')?.getAttribute('autocomplete')).toBe(
      'current-password',
    );
  });

  it('keeps the board mounted while another page is open and drops it on logout', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    workspace.startEngineGame({ color: 'w', strength: 1 });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const playground = element.querySelector('app-play-ground');

    workspace.openLibrary('1. e4 *');
    await fixture.whenStable();
    expect(boardVisible()).toBe(false);
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('#game-name')).not.toBeNull();

    await router.navigateByUrl('/play');
    await fixture.whenStable();
    expect(boardVisible()).toBe(true);
    expect(element.querySelector('app-play-ground')).toBe(playground);
    expect(element.querySelector('app-game-library')).toBeNull();

    // The session ends without the app's logout, e.g. in another tab.
    auth.user.set(null);
    await fixture.whenStable();
    expect(workspace.board()).toBeNull();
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

  async function submit(form: HTMLFormElement): Promise<void> {
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
  }

  const fieldError = (field: string): string | undefined =>
    fixture.nativeElement.querySelector(`#${field}-error`)?.textContent?.trim();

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
    workspace.isSignUp.set(true);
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

  it('should submit credentials to Firebase Auth and clear the form', async () => {
    const form = fillForm();

    await submit(form);

    expect(auth.login).toHaveBeenCalledWith('test@example.com', 'test-password');
    expect(auth.register).not.toHaveBeenCalled();
    expect(form.querySelector<HTMLInputElement>('#password')!.value).toBe('');
    expect(workspace.pending()).toBe(false);
  });

  it('should register the username and reject mismatched passwords', async () => {
    workspace.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    form.querySelector<HTMLInputElement>('#confirm-password')!.value = 'different-password';

    await submit(form);

    expect(auth.register).not.toHaveBeenCalled();
    expect(fieldError('confirm-password')).toBe('The passwords do not match.');

    form.querySelector<HTMLInputElement>('#confirm-password')!.value = 'test-password';
    await submit(form);

    expect(auth.register).toHaveBeenCalledWith('TestUser', 'test@example.com', 'test-password');
    expect(workspace.error()).toBe('');
  });

  it('requires explicit acceptance of the Terms of Use before registration', async () => {
    workspace.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = false;

    await submit(form);

    expect(auth.register).not.toHaveBeenCalled();
    expect(fieldError('terms')).toContain('must accept the Terms of Use');
    expect(document.activeElement).toBe(form.querySelector('#accept-terms'));

    form.querySelector<HTMLInputElement>('#accept-terms')!.checked = true;
    await submit(form);

    expect(auth.register).toHaveBeenCalledWith('TestUser', 'test@example.com', 'test-password');
  });

  it('allows single spaces in usernames and shows an occupied name under its field', async () => {
    workspace.isSignUp.set(true);
    await fixture.whenStable();
    const form = fillForm(true);
    const name = form.querySelector<HTMLInputElement>('#name')!;
    name.value = 'Test-User';
    await submit(form);
    expect(fieldError('name')).toContain('single spaces');
    expect(auth.register).not.toHaveBeenCalled();

    name.value = '  Test   User  ';
    auth.register.mockRejectedValueOnce(new UsernameTakenError());
    await submit(form);
    await fixture.whenStable();
    expect(auth.register).toHaveBeenCalledWith('Test User', 'test@example.com', 'test-password');
    expect(fieldError('name')).toContain('already in use');
    expect(document.activeElement).toBe(name);
  });

  it('keeps the mode and the taken name when the form is rebuilt during registration', async () => {
    component.workspace.isSignUp.set(true);
    await fixture.whenStable();
    // Firebase signs the new account in before the name reservation fails and removes it again.
    auth.register.mockImplementationOnce(async () => {
      auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
      await fixture.whenStable();
      auth.user.set(null);
      throw new UsernameTakenError();
    });
    await submit(fillForm(true));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('#confirm-password')).not.toBeNull();
    expect(fieldError('name')).toContain('already in use');
    expect(workspace.pending()).toBe(false);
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
      new AppError('wrong-credentials'),
    );
    const form = fillForm();

    await submit(form);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'The email or password is incorrect.',
    );
    expect(workspace.pending()).toBe(false);
  });

  it('should prevent duplicate submissions while waiting', async () => {
    let finish!: () => void;
    auth.login.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const form = fillForm();
    await submit(form);
    expect(form.querySelector('fieldset')!.disabled).toBe(true);
    await submit(form);
    expect(auth.login).toHaveBeenCalledTimes(1);

    finish();
    await fixture.whenStable();
    expect(workspace.pending()).toBe(false);
  });

  it('should report logout failures', async () => {
    auth.logout.mockRejectedValue(new AppError('offline'));

    await workspace.logout();

    expect(workspace.error()).toContain('Connection failed');
    expect(workspace.pending()).toBe(false);
  });

  it('should display the restored session and log out', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    auth.logout.mockImplementation(async () => auth.user.set(null));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('[role="status"]')?.textContent).toContain('Test User');
    expect(element.querySelector('app-home')).not.toBeNull();
    expect(element.querySelector('#email')).toBeNull();
    await press('Log Out', 'nav');

    expect(auth.logout).toHaveBeenCalledOnce();
    expect(element.querySelector('app-home')).toBeNull();
    expect(element.querySelector('form')).not.toBeNull();
  });

  it('should show the menu after login and retain it if logout fails', async () => {
    const form = fillForm();
    auth.login.mockImplementation(async () => {
      auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    });
    await submit(form);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('app-home')).not.toBeNull();
    expect(element.querySelector('#email')).toBeNull();

    auth.logout.mockRejectedValue(new AppError('offline'));
    await press('Log Out', 'nav');

    expect(element.querySelector('app-home')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Connection failed');
  });

  it('should replace the menu with a playground and log out through its burger menu', async () => {
    auth.user.set({ displayName: 'Test User', email: 'test@example.com' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    await press('Board', 'nav');

    expect(element.querySelector('app-home')).toBeNull();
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
