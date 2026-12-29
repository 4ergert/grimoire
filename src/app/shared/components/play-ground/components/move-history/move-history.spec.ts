import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MoveHistory } from './move-history';

describe('MoveHistory comments', () => {
  let fixture: ComponentFixture<MoveHistory>;
  let element: HTMLElement;

  const row = (comment = '') => ({
    number: 1,
    white: { id: 1, san: 'e4', name: '1. e4', comment: '' },
    black: { id: 2, san: 'e5', name: '1... e5', comment },
    variations: [],
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MoveHistory] }).compileComponents();
    fixture = TestBed.createComponent(MoveHistory);
    element = fixture.nativeElement;
    fixture.componentRef.setInput('canSave', true);
    fixture.componentRef.setInput('history', [row()]);
    fixture.componentRef.setInput('allowComments', true);
  });

  it('emits the comment for a move after editing it', () => {
    const emitted: { id: number; text: string }[] = [];
    fixture.componentInstance.commentChange.subscribe((event) => emitted.push(event));
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.comment-button')!.click();
    fixture.detectChanges();
    const input = element.querySelector<HTMLInputElement>('.comment-input')!;
    input.value = 'Open game';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();

    expect(emitted).toEqual([{ id: 2, text: 'Open game' }]);
    expect(element.querySelector('.comment-input')).toBeNull();
  });

  it('shows existing comments below their move', () => {
    fixture.componentRef.setInput('history', [row('Open game')]);
    fixture.detectChanges();

    expect(element.querySelector('.comment-text')?.textContent?.trim()).toBe('Open game');
  });

  it('collapses the variations of a turn but never hides the current or a new one', async () => {
    const line = (id: number, san: string) => ({
      moves: [{ id, san, name: `1. ${san}`, comment: '', label: '1.' }],
      variations: [],
    });
    const show = async (...variations: ReturnType<typeof line>[]) => {
      fixture.componentRef.setInput('history', [{ ...row(), variations }]);
      await fixture.whenStable();
    };
    const toggle = async () => {
      element.querySelector<HTMLButtonElement>('.variation-toggle')!.click();
      await fixture.whenStable();
    };
    const tree = () => element.querySelector('.variation-tree');
    await show(line(3, 'd4'), line(4, 'c4'));
    const button = element.querySelector('.variation-toggle')!;
    expect(button.getAttribute('aria-label')).toBe('Variations of move 1 (2)');
    expect(tree()!.querySelectorAll('li')).toHaveLength(2);

    await toggle();
    expect(tree()).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    fixture.componentRef.setInput('currentId', 4);
    await fixture.whenStable();
    expect(tree()).not.toBeNull();

    await toggle();
    expect(tree()).toBeNull();
    await show(line(3, 'd4'), line(4, 'c4'), line(5, 'Nf3'));
    expect(tree()!.querySelectorAll('li')).toHaveLength(3);
  });

  it('hides the comment button when comments are not allowed', () => {
    fixture.componentRef.setInput('allowComments', false);
    fixture.detectChanges();

    expect(element.querySelector('.comment-button')).toBeNull();
  });
});

describe('MoveHistory PGN copy', () => {
  let fixture: ComponentFixture<MoveHistory>;
  let element: HTMLElement;
  const writeText = vi.fn();

  const button = () =>
    Array.from(element.querySelectorAll<HTMLButtonElement>('.move-history-footer button')).find(
      (candidate) => candidate.textContent?.includes('PGN') || candidate.textContent?.includes('Copy'),
    );

  beforeEach(async () => {
    vi.useFakeTimers();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await TestBed.configureTestingModule({ imports: [MoveHistory] }).compileComponents();
    fixture = TestBed.createComponent(MoveHistory);
    element = fixture.nativeElement;
    fixture.componentRef.setInput('canSave', true);
    fixture.componentRef.setInput('history', [
      { number: 1, white: { id: 1, san: 'e4', name: '1. e4', comment: '' }, black: null, variations: [] },
    ]);
    fixture.componentRef.setInput('pgn', '1. e4 *');
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('copies the PGN and confirms it briefly once a move is recorded', async () => {
    fixture.detectChanges();
    expect(button()?.textContent?.trim()).toBe('Copy PGN');

    button()!.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith('1. e4 *');
    expect(button()?.textContent?.trim()).toBe('PGN copied');

    await vi.advanceTimersByTimeAsync(2000);
    fixture.detectChanges();
    expect(button()?.textContent?.trim()).toBe('Copy PGN');
  });

  it('reports a failed copy when the clipboard is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    writeText.mockRejectedValue(new Error('denied'));
    document.execCommand = vi.fn(() => false);
    fixture.detectChanges();

    button()!.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(button()?.textContent?.trim()).toBe('Copy failed');
  });

  it('is hidden while no move is recorded', () => {
    fixture.componentRef.setInput('history', []);
    fixture.componentRef.setInput('pgn', '');
    fixture.detectChanges();

    expect(element.querySelector('.move-history-footer')).toBeNull();
  });
});
