import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PlayGround } from './play-ground';
import { I18n } from '../../../core/i18n/i18n';
import { Square } from 'chess.js';
import { vi } from 'vitest';

describe('PlayGround', () => {
  let component: PlayGround;
  let fixture: ComponentFixture<PlayGround>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayGround],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayGround);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should import a PGN from the empty move history', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const openImport = Array.from(element.querySelectorAll<HTMLButtonElement>('.move-history button'))
      .find((button) => button.textContent?.trim() === 'Insert PGN')!;
    expect(openImport).toBeTruthy();
    expect(element.querySelector('.move-history')?.textContent).not.toContain('No moves yet.');

    openImport.click();
    await fixture.whenStable();
    const textarea = element.querySelector<HTMLTextAreaElement>('#pgn-input')!;
    textarea.value = '1. e4 e5 2. Nf3 *';
    textarea.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(component.moveHistory()).toEqual([
      { number: 1, white: 'e4', black: 'e5' },
      { number: 2, white: 'Nf3', black: '' },
    ]);
    expect(component.board()[5][5]?.type).toBe('n');
    expect(element.querySelector('.board-column [role="alert"]')).toBeNull();
  });

  it('steps through the moves with the arrow keys, but not from a text field', async () => {
    component.importPgn('1. e4 e5 2. Nf3 *');
    await fixture.whenStable();
    const press = (key: string, target: Element = document.body, altKey = false) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, altKey, bubbles: true, cancelable: true }));
      return component.game.cursor();
    };
    const field = fixture.nativeElement.appendChild(document.createElement('input'));

    expect(press('ArrowLeft')).toBe(2);
    expect(press('ArrowUp')).toBe(0);
    expect(press('ArrowRight')).toBe(1);
    expect(press('ArrowDown')).toBe(3);
    expect(press('ArrowLeft', field)).toBe(3);
    expect(press('ArrowLeft', document.body, true)).toBe(3);
  });

  it('should show an error and keep the current game when an invalid PGN is submitted', async () => {
    const element: HTMLElement = fixture.nativeElement;
    Array.from(element.querySelectorAll<HTMLButtonElement>('.move-history button'))
      .find((button) => button.textContent?.trim() === 'Insert PGN')!
      .click();
    await fixture.whenStable();
    const textarea = element.querySelector<HTMLTextAreaElement>('#pgn-input')!;
    textarea.value = '1. e5 *';
    textarea.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(component.moveHistory()).toEqual([]);
    expect(component.board()[6][4]?.type).toBe('p');
    expect(element.querySelector('.move-history [role="alert"]')?.textContent).toContain(
      'This PGN could not be loaded.',
    );
  });

  it('should navigate created moves and keep the earlier line when starting a variation', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const controls = element.querySelector('app-move-navigation')!;
    const buttons = Array.from(controls.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim()))
      .toEqual(['Start', 'Previous move', 'Next move', 'End']);
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[2].disabled).toBe(true);

    move('e2', 'e4');
    move('e7', 'e5');
    await fixture.whenStable();
    expect(controls.textContent).toContain('2/2');

    buttons[1].click();
    await fixture.whenStable();
    expect(component.game.cursor()).toBe(1);
    expect(component.board()[4][4]?.color).toBe('w');
    expect(component.board()[3][4]).toBeNull();
    expect(buttons[2].disabled).toBe(false);

    buttons[2].click();
    await fixture.whenStable();
    expect(component.game.cursor()).toBe(2);
    expect(component.board()[3][4]?.color).toBe('b');

    buttons[1].click();
    await fixture.whenStable();
    move('c7', 'c5');
    await fixture.whenStable();
    expect(component.game.timelineMoves()).toEqual(['e4', 'c5']);
    expect(component.game.cursor()).toBe(2);
    expect(buttons[2].disabled).toBe(true);
  });

  it('should navigate to a position by clicking its move in Create history', async () => {
    move('e2', 'e4');
    move('e7', 'e5');
    move('g1', 'f3');
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const e4 = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.move-history .move-link'),
    ).find((button) => button.textContent?.trim() === 'e4')!;
    expect(e4).toBeTruthy();

    e4.click();
    await fixture.whenStable();

    expect(component.game.cursor()).toBe(1);
    expect(component.board()[4][4]?.color).toBe('w');
    expect(component.board()[3][4]).toBeNull();
    expect(e4.getAttribute('aria-pressed')).toBe('true');
    expect(component.game.timelineMoves()).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('should toggle the burger menu, restart the game and forward logout', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const menu = element.querySelector<HTMLDetailsElement>('app-game-controls details')!;
    const trigger = menu.querySelector('summary')!;
    const buttons = Array.from(menu.querySelectorAll('button'));
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'Create New', 'Flip board', 'Board colors', 'Main Menu', 'Log Out',
    ]);
    expect(menu.open).toBe(false);
    trigger.click();
    expect(menu.open).toBe(true);
    trigger.click();
    expect(menu.open).toBe(false);

    move('e2', 'e4');
    await fixture.whenStable();
    trigger.click();
    buttons[0].click();
    await fixture.whenStable();
    expect(component.moveHistory()).toHaveLength(0);
    expect(menu.open).toBe(false);

    const logout = vi.fn();
    component.logout.subscribe(logout);
    fixture.componentRef.setInput('pending', true);
    await fixture.whenStable();
    expect(buttons[4].disabled).toBe(true);
    fixture.componentRef.setInput('pending', false);
    await fixture.whenStable();
    trigger.click();
    buttons[4].click();
    expect(logout).toHaveBeenCalledOnce();
    expect(menu.open).toBe(false);
  });

  it('should close the game menu when clicking outside it', () => {
    const element: HTMLElement = fixture.nativeElement;
    const menu = element.querySelector<HTMLDetailsElement>('app-game-controls details')!;
    menu.querySelector('summary')!.click();
    expect(menu.open).toBe(true);

    element.querySelector<HTMLElement>('.game-status')!.click();

    expect(menu.open).toBe(false);
  });

  it('keeps analysis out of the Create and training menus', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const menuAnalysis = () => Array.from(
      element.querySelectorAll<HTMLButtonElement>('.game-menu-actions button'),
    ).find((button) => button.textContent?.trim() === 'Analyse position');

    expect(menuAnalysis()).toBeUndefined();
    expect(element.querySelector('.analysis-row .analyse-position')).toBeNull();

    fixture.componentRef.setInput('openedGame', { pgn: '1. e4 e5 *' });
    await fixture.whenStable();
    expect(menuAnalysis()).toBeUndefined();
    // Opened saved games are analysed permanently, like local games.
    expect(element.querySelector('.analysis-row .analyse-position')).toBeNull();
    expect(component.engineMode()).toBe('analysis');

    fixture.componentRef.setInput('trainingFolder', {
      id: 'folder',
      name: 'Training',
      color: 'w',
      games: [{ id: 'game', name: 'Game', pgn: '1. e4 e5 *' }],
    });
    await fixture.whenStable();
    expect(menuAnalysis()).toBeUndefined();
    expect(element.querySelector('.analysis-row .analyse-position')).toBeNull();
  });

  it('should save from a native button in the move history header', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const button = element.querySelector<HTMLButtonElement>('.move-history-header button')!;
    const saved = vi.fn();
    component.saveGame.subscribe(saved);

    expect(button.textContent).toContain('Save to repertoire');
    expect(button.hasAttribute('custom-button')).toBe(false);
    expect(button.disabled).toBe(true);
    expect(element.querySelector('app-game-controls')?.textContent).not.toContain('Save to repertoire');

    move('e2', 'e4');
    await fixture.whenStable();
    expect(button.disabled).toBe(false);
    button.click();
    expect(saved).toHaveBeenCalledWith(expect.stringContaining('1. e4'));

    component.promotion.set({ from: 'a7', to: 'a8' });
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    expect(element.querySelector('.update_button')).toBeNull();
  });

  it('should display the live game status in the controls above the board', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const board = element.querySelector('app-chess-board')!;
    const controls = element.querySelector('app-game-controls')!;
    const row = controls.querySelector('.game-status-row')!;
    const status = row.querySelector('.game-status')!;

    expect(row.classList.contains('game-status-row')).toBe(true);
    expect(status.classList.contains('game-status')).toBe(true);
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toContain('White to move.');
    expect(controls.querySelector('[role="status"]')).toBe(status);
    expect(controls.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    move('e2', 'e4');
    await fixture.whenStable();
    expect(status.textContent).toContain('Black to move.');
  });

  it('should render an 8 by 8 board with coordinates and alternating squares', () => {
    const element: HTMLElement = fixture.nativeElement;
    const squares = element.querySelectorAll<HTMLElement>('.square');

    expect(squares).toHaveLength(64);
    expect(element.querySelector('[aria-label^="a8 "]')).not.toBeNull();
    expect(element.querySelector('[aria-label^="h1 "]')).not.toBeNull();
    expect(squares[0].classList.contains('light')).toBe(true);
    expect(squares[1].classList.contains('light')).toBe(false);
    expect(squares[8].classList.contains('light')).toBe(false);
  });

  it('should render the game status, controls and piece labels in German', async () => {
    const i18n = TestBed.inject(I18n);
    try {
      i18n.setLanguage('de');
      await fixture.whenStable();
      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('.game-status')?.textContent).toContain('Weiß ist am Zug.');
      expect(element.querySelector('[aria-label="Brett drehen"]')).not.toBeNull();
      expect(element.querySelector('[aria-label="e2 Weißer Bauer"]')).not.toBeNull();

      move('e2', 'e4');
      await fixture.whenStable();
      expect(element.querySelector('.game-status')?.textContent).toContain('Schwarz ist am Zug.');
    } finally {
      localStorage.removeItem('grimoire.language');
      i18n.setLanguage('en');
      localStorage.removeItem('grimoire.language');
    }
  });

  function move(from: Square, to: Square): void {
    component.select(from);
    component.select(to);
  }

  function position(fen: string): void {
    component.game.loadPgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`);
  }

  it('should flip coordinates and pieces while preserving correct move input', async () => {
    const element: HTMLElement = fixture.nativeElement;
    const menu = element.querySelector<HTMLDetailsElement>('app-game-controls details')!;
    const flip = menu.querySelector<HTMLButtonElement>('.game-menu-actions button[aria-label="Flip board"]')!;
    expect(flip.textContent?.trim()).toBe('Flip board');
    expect(flip.getAttribute('aria-pressed')).toBe('false');
    menu.querySelector('summary')!.click();
    expect(menu.open).toBe(true);
    flip.click();
    await fixture.whenStable();
    expect(menu.open).toBe(false);
    expect(flip.getAttribute('aria-pressed')).toBe('true');
    expect(element.querySelector('.square')?.getAttribute('data-square')).toBe('h1');
    expect(
      Array.from(element.querySelectorAll('.file-labels-top span'), (span) =>
        span.textContent?.trim(),
      ),
    ).toEqual(['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']);
    expect(element.querySelector('.analysis-bar')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('[data-square="e2"]')!.click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-square="e4"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-square="e4"] .piece')).not.toBeNull();
    expect(component.moveHistory()[0].white).toBe('e4');
    flip.click();
    await fixture.whenStable();
    expect(element.querySelector('.square')?.getAttribute('data-square')).toBe('a8');
    expect(component.board()[4][4]?.color).toBe('w');
  });

  it('should animate moves in the flipped board direction', async () => {
    const element: HTMLElement = fixture.nativeElement;
    component.flipped.set(true);
    await fixture.whenStable();
    const board = element.querySelector<HTMLElement>('.chessboard')!;
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      ...board.getBoundingClientRect(),
      width: 400,
    });
    const animate = vi.fn(() => ({ cancel: vi.fn() }));
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
    try {
      move('e2', 'e4');
      await fixture.whenStable();
      expect(animate).toHaveBeenCalledWith(
        [
          { transform: 'translate(0px, -100px)', zIndex: '2' },
          { transform: 'translate(0, 0)', zIndex: '2' },
        ],
        expect.objectContaining({ duration: 260 }),
      );
    } finally {
      fixture.destroy();
      if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
      else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    }
  });

  it('should train a folder without revealing the game name or move list', async () => {
    fixture.componentRef.setInput('trainingFolder', {
      id: 'folder',
      name: 'Spanish',
      color: 'w',
      games: [{ id: 'game', name: 'Secret variation', pgn: '1. e4 e5 2. Nf3 Nc6 *' }],
    });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      const button = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent?.trim() === label,
      )!;
      button.click();
      await fixture.whenStable();
    };
    expect(element.querySelector('.move-history')).toBeNull();
    expect(element.textContent).not.toContain('Secret variation');
    expect(element.textContent).not.toContain('Train White');
    expect(component.training()?.color()).toBe('w');
    move('d2', 'd4');
    await fixture.whenStable();
    expect(component.training()?.mistakes()).toBe(1);
    expect(component.board()[6][3]?.type).toBe('p');
    await click('Hint');
    expect(
      element.querySelector('[aria-label="e2 White Pawn"]')?.classList.contains('hint-square'),
    ).toBe(true);
    expect(element.querySelectorAll('.legal-target')).toHaveLength(0);
    await click('Show');
    expect(element.textContent).toContain('Saved move: e4');
    await click('Play shown move');
    expect(component.board()[3][4]?.color).toBe('b');
    move('g1', 'f3');
    await fixture.whenStable();
    expect(element.textContent).toContain('Round complete!');
    await click('Restart round');
    expect(component.training()?.ply()).toBe(0);
    expect(component.training()?.mistakes()).toBe(0);
  });

  it('should export PGN and reopen it at the start position', async () => {
    move('e2', 'e4');
    move('e7', 'e5');
    const saved = vi.fn();
    component.saveGame.subscribe(saved);
    component.save();
    const pgn: string = saved.mock.calls[0][0];
    expect(pgn).toContain('1. e4 e5');
    expect(pgn).toContain('[Result "*"]');
    fixture.componentRef.setInput('openedGame', { pgn });
    await fixture.whenStable();
    expect(component.game.timelineMoves()).toEqual(['e4', 'e5']);
    expect(component.board()[6][4]?.type).toBe('p');
    expect(component.hasChanges()).toBe(false);
    const element: HTMLElement = fixture.nativeElement;
    const next = element.querySelector<HTMLButtonElement>('nav button[aria-label="Next move"]')!;
    next.click();
    await fixture.whenStable();
    expect(component.board()[4][4]?.color).toBe('w');
    next.click();
    await fixture.whenStable();
    expect(component.board()[3][4]?.color).toBe('b');
    expect(next.disabled).toBe(true);
    component.restart();
    await fixture.whenStable();
    expect(component.moveHistory()).toEqual([]);
    expect(element.querySelector('.update_button')).toBeNull();
  });

  it('shows variations below the main line and saves them as changes', async () => {
    fixture.componentRef.setInput('openedGame', { pgn: '1. e4 e5 {Open game} 2. Nf3 *' });
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const rows = () =>
      Array.from(element.querySelectorAll('.move-history tbody tr:not(.comment-row)'), (row) =>
        Array.from(row.querySelectorAll('.move-label, .move-link, th'), (cell) =>
          cell.textContent?.trim(),
        ),
      );
    const update = vi.fn();
    component.updateGame.subscribe(update);

    component.game.navigate(1);
    move('c7', 'c5');
    move('g1', 'f3');
    await fixture.whenStable();

    expect(rows()).toEqual([
      ['1.', 'e4', 'e5'],
      ['1...', 'c5', '2.', 'Nf3'],
      ['2.', 'Nf3'],
    ]);
    expect(element.querySelector('.comment-text')?.textContent?.trim()).toBe('Open game');
    element.querySelector<HTMLButtonElement>('.update_button')!.click();
    expect(update.mock.calls[0][0]).toContain('1. e4 e5 {Open game} (1... c5 2. Nf3) 2. Nf3 *');

    element.querySelector<HTMLButtonElement>('.variation-row .move-link')!.click();
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('.remove_button')!.click();
    await fixture.whenStable();
    expect(rows()).toEqual([
      ['1.', 'e4', 'e5'],
      ['2.', 'Nf3'],
    ]);
    expect(component.hasChanges()).toBe(false);
  });

  it('should replay a saved setup position including castling', async () => {
    position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    move('e1', 'g1');
    const saved = vi.fn();
    component.saveGame.subscribe(saved);
    component.save();
    fixture.componentRef.setInput('openedGame', { pgn: saved.mock.calls[0][0] });
    await fixture.whenStable();
    expect(component.board()[7][4]?.type).toBe('k');
    component.game.navigate(1);
    expect(component.board()[7][6]?.type).toBe('k');
    expect(component.board()[7][5]?.type).toBe('r');
  });

  it('should record legal moves by turn and clear the rendered history on restart', async () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.move-history')?.textContent).toContain('Insert PGN');
    expect(element.querySelector('.move-history table')).toBeNull();
    component.select('e2');
    component.select('e5');
    expect(component.moveHistory()).toEqual([]);
    move('e2', 'e4');
    expect(component.moveHistory()).toEqual([{ number: 1, white: 'e4', black: '' }]);
    move('e7', 'e5');
    move('g1', 'f3');
    await fixture.whenStable();
    const rows = element.querySelectorAll('.move-history tbody tr');
    expect(
      Array.from(rows, (row) => Array.from(row.children, (cell) => cell.textContent?.trim())),
    ).toEqual([
      ['1.', 'e4', 'e5', '\u{1F4AC}'],
      ['2.', 'Nf3', '', '\u{1F4AC}'],
    ]);
    component.restart();
    await fixture.whenStable();
    expect(component.moveHistory()).toEqual([]);
    expect(element.querySelector('.move-history table')).toBeNull();
  });

  it('should start with 32 pieces and White to move', () => {
    expect(fixture.nativeElement.querySelectorAll('.piece')).toHaveLength(32);
    expect(component.status()).toBe('White to move.');
  });

  it('should mark legal destinations, reject illegal moves and alternate turns', async () => {
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('[aria-label="e2 White Pawn"]')!.click();
    await fixture.whenStable();
    expect(element.querySelectorAll('.legal-target')).toHaveLength(2);
    expect(component.legalTargets()).toEqual(expect.arrayContaining(['e3', 'e4']));
    component.select('e5');
    expect(component.board()[6][4]?.type).toBe('p');
    move('e2', 'e4');
    expect(component.board()[4][4]?.color).toBe('w');
    expect(component.board()[6][4]).toBeNull();
    expect(component.status()).toBe('Black to move.');
    component.select('d2');
    expect(component.selected()).toBeNull();
  });

  it('should capture en passant', () => {
    move('e2', 'e4');
    move('a7', 'a6');
    move('e4', 'e5');
    move('d7', 'd5');
    move('e5', 'd6');
    expect(component.board()[2][3]?.color).toBe('w');
    expect(component.board()[3][3]).toBeNull();
    expect(component.moveHistory()[2].white).toBe('exd6');
  });

  it('should castle and move the rook with the king', () => {
    position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    move('e1', 'g1');
    expect(component.board()[7][6]?.type).toBe('k');
    expect(component.board()[7][5]?.type).toBe('r');
    expect(component.board()[7][7]).toBeNull();
    move('e8', 'c8');
    expect(component.board()[0][2]?.type).toBe('k');
    expect(component.board()[0][3]?.type).toBe('r');
    expect(component.moveHistory()).toEqual([{ number: 1, white: 'O-O', black: 'O-O-O' }]);
  });

  it('should disallow castling through check and moves exposing the king', () => {
    position('k4r2/8/8/8/8/8/8/4K2R w K - 0 1');
    component.select('e1');
    expect(component.legalTargets()).not.toContain('g1');
    position('k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1');
    component.select('e2');
    expect(component.legalTargets()).not.toContain('d2');
  });

  it('should offer all four promotion pieces and apply the chosen piece', async () => {
    position('7k/P7/8/8/8/8/8/7K w - - 0 1');
    move('a7', 'a8');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('.promotion button')).toHaveLength(5);
    expect(
      Array.from(element.querySelectorAll('.promotion button'), (button) =>
        button.textContent?.trim(),
      ),
    ).toEqual(['Queen', 'Rook', 'Bishop', 'Knight', 'Cancel']);
    expect(component.board()[1][0]?.type).toBe('p');
    expect(component.moveHistory()).toEqual([]);
    component.select('h1');
    expect(component.promotion()).toEqual({ from: 'a7', to: 'a8' });
    component.promote('n');
    expect(component.board()[0][0]?.type).toBe('n');
    expect(component.promotion()).toBeNull();
    expect(component.moveHistory()[0].white).toBe('a8=N');
  });

  it('should show the pieces of the promoting side on the board and cancel with Escape', async () => {
    position('7k/8/8/8/8/8/p7/7K b - - 0 1');
    move('a2', 'a1');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-chess-board .promotion img')?.getAttribute('src')).toBe(
      '/img/chess-pieces/black-queen.svg',
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(component.promotion()).toBeNull();
    expect(element.querySelector('.promotion')).toBeNull();
    expect(component.moveHistory()).toEqual([]);
  });

  it('should report checkmate, stop play and restart', () => {
    move('f2', 'f3');
    move('e7', 'e5');
    move('g2', 'g4');
    move('d8', 'h4');
    expect(component.status()).toBe('Checkmate! Black wins.');
    expect(component.moveHistory()[1].black).toBe('Qh4#');
    component.select('e2');
    expect(component.selected()).toBeNull();
    component.restart();
    expect(component.status()).toBe('White to move.');
    expect(component.board().flat().filter(Boolean)).toHaveLength(32);
  });

  it('should report check, stalemate and insufficient material', () => {
    position('7k/8/8/8/8/8/7r/7K w - - 0 1');
    expect(component.status()).toBe('White to move - Check!');
    position('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(component.status()).toBe('Draw by stalemate.');
    position('7k/8/8/8/8/8/8/K7 w - - 0 1');
    expect(component.status()).toBe('Draw by insufficient material.');
  });

  it('should detect repetition and the fifty-move rule', () => {
    for (let repetition = 0; repetition < 2; repetition++) {
      move('g1', 'f3');
      move('g8', 'f6');
      move('f3', 'g1');
      move('f6', 'g8');
    }
    expect(component.status()).toBe('Draw by threefold repetition.');
    position('7k/8/8/8/8/8/8/KR6 w - - 100 51');
    expect(component.status()).toBe('Draw by the fifty-move rule.');
  });

  it('should display ranks 8 to 1 on the left and the analysis bar on the right', () => {
    const element: HTMLElement = fixture.nativeElement;
    const labels = element.querySelectorAll('.rank-labels');

    expect(labels).toHaveLength(1);
    expect(
      Array.from(labels[0].querySelectorAll('span'), (span) => span.textContent?.trim()),
    ).toEqual(['8', '7', '6', '5', '4', '3', '2', '1']);
    expect(element.querySelector('.analysis-bar')).not.toBeNull();
  });

  it('should display files a to h above and below the board', () => {
    const element: HTMLElement = fixture.nativeElement;
    const labels = element.querySelectorAll('.file-labels');

    expect(labels).toHaveLength(2);
    expect(labels[0].classList.contains('file-labels-top')).toBe(true);
    for (const label of labels) {
      expect(
        Array.from(label.querySelectorAll('span'), (span) => span.textContent?.trim()),
      ).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    }
  });
});
