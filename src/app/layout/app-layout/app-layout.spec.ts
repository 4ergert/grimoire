import { ComponentFixture, TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { afterEach, vi } from 'vitest';

import { AppLayout } from './app-layout';
import { appPages } from '../../app-pages.routes';
import { Auth } from '../../core/auth/auth';
import { StartPage } from '../../core/services/start-page';
import { Workspace } from '../../core/services/workspace';
import { GameLibrary } from '../../core/library/game-library';
import { I18n } from '../../core/i18n/i18n';

describe('AppLayout', () => {
  let fixture: ComponentFixture<AppLayout>;
  let element: HTMLElement;
  const verified = signal(true);
  const auth = {
    user: signal({ email: 'test@example.com' }),
    username: signal('Ada'),
    usernameUnavailable: signal(false),
    emailVerified: computed(() => verified()),
  };

  const entries = () => Array.from(element.querySelectorAll<HTMLElement>('nav .nav_item'));
  const labels = () => entries().map((entry) => entry.textContent?.trim());

  beforeEach(async () => {
    verified.set(true);
    // Keeps the app on the home page; without it, About greets the user.
    localStorage.setItem('grimoire.startAtHome', 'true');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.open = true; }),
    });
    await TestBed.configureTestingModule({
      imports: [AppLayout],
      providers: [
        provideRouter(appPages),
        { provide: Auth, useValue: auth },
        { provide: GameLibrary, useValue: { list: async () => [] } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppLayout);
    element = fixture.nativeElement;
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.removeItem('grimoire.startAtHome');
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    vi.restoreAllMocks();
  });

  it('greets a verified user with About until the home page is chosen', async () => {
    const router = TestBed.inject(Router);
    fixture.destroy();
    TestBed.inject(StartPage).setAtHome(false);
    verified.set(false);
    const next = TestBed.createComponent(AppLayout);
    await next.whenStable();
    expect(router.url).toBe('/');

    verified.set(true);
    await next.whenStable();
    expect(router.url).toBe('/about');

    const box = (next.nativeElement as HTMLElement).querySelector<HTMLInputElement>('app-about input')!;
    expect(box.checked).toBe(false);
    box.click();
    expect(localStorage.getItem('grimoire.startAtHome')).toBe('true');
  });

  it('lists the areas including About and marks the current page', async () => {
    expect(labels()).toEqual([
      'Home', 'Repertoire', 'Board', 'Stockfish', 'About', 'Settings', 'Log Out',
    ]);
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Home');

    entries()[1].click();
    await fixture.whenStable();
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Repertoire');
    expect(element.querySelector('.topbar')?.textContent).toContain('Repertoire');
    expect(element.querySelector('app-game-library')).not.toBeNull();
  });

  it('collapses the sidebar by its button and remembers that', async () => {
    const toggle = element.querySelector<HTMLButtonElement>('.sidebar_toggle')!;
    expect(element.classList).not.toContain('collapsed');

    toggle.click();
    await fixture.whenStable();

    expect(element.classList).toContain('collapsed');
    expect(toggle.getAttribute('aria-label')).toBe('Expand sidebar');
    const reopened = TestBed.createComponent(AppLayout);
    expect(reopened.componentInstance.collapsed()).toBe(true);
    localStorage.removeItem('grimoire.sidebarCollapsed');
  });

  it('shows about and settings as pages in the content area', async () => {
    element.querySelector<HTMLAnchorElement>('nav .about')!.click();
    await fixture.whenStable();
    expect(element.querySelector('.content app-about')?.textContent).toContain('Your spellbook of openings');
    expect(element.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('About');

    element.querySelector<HTMLAnchorElement>('nav .settings')!.click();
    await fixture.whenStable();
    expect(element.querySelector('.content app-account-settings #delete-password')).not.toBeNull();
    expect(element.querySelector('.topbar')?.textContent).toContain('Settings');
    expect(element.querySelector('dialog')).toBeNull();
  });

  it('disables actions while a request is pending, but keeps navigation usable', async () => {
    TestBed.inject(Workspace).pending.set(true);
    await fixture.whenStable();
    const disabled = Array.from(element.querySelectorAll<HTMLButtonElement>('nav button:disabled'));

    expect(disabled.map((button) => button.textContent?.trim())).toEqual(['Log Out']);
  });

  it('only offers verification, About and account actions to unverified users', async () => {
    verified.set(false);
    await fixture.whenStable();

    expect(labels()).toEqual(['Home', 'About', 'Settings', 'Log Out']);
    expect(element.textContent).toContain('I have verified');
    expect(element.querySelector('app-legal-footer')).not.toBeNull();

    element.querySelector<HTMLAnchorElement>('nav .settings')!.click();
    await fixture.whenStable();
    expect(element.querySelector('app-account-settings')).not.toBeNull();

    await TestBed.inject(Router).navigateByUrl('/repertoire');
    await fixture.whenStable();
    expect(element.querySelector('app-game-library')).toBeNull();
    expect(element.textContent).toContain('I have verified');
  });

  it('offers working legal links', async () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const links = element.querySelectorAll<HTMLAnchorElement>('app-legal-footer a');
    const paths = ['/impressum', '/datenschutz', '/nutzungsbedingungen'];

    expect(Array.from(links, (link) => link.getAttribute('href'))).toEqual(paths);
    for (const [index, path] of paths.entries()) {
      links[index].click();
      const target = navigate.mock.calls.at(-1)![0];
      expect(typeof target === 'string' ? target : router.serializeUrl(target)).toBe(path);
    }
  });

  it('renders the frame, the home page and translated errors in German', async () => {
    TestBed.inject(I18n).setLanguage('de');
    try {
      TestBed.inject(Workspace).error.set('The email or password is incorrect.');
      await fixture.whenStable();
      const text = element.textContent;
      expect(text).toContain('Willkommen zurück, Ada');
      expect(text).toContain('Jede Eröffnung beginnt mit einem Plan.');
      expect(text).toContain('Über');
      expect(text).toContain('Abmelden');
      expect(text).toContain('Die E-Mail-Adresse oder das Passwort ist falsch.');
      expect(element.querySelector('[aria-label="Gegen Stockfish spielen"]')).not.toBeNull();
    } finally {
      TestBed.inject(I18n).setLanguage('en');
      localStorage.removeItem('grimoire.language');
    }
  });
});
