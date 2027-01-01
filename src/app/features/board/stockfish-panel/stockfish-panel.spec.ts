import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Chess } from 'chess.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayGround } from '../play-ground/play-ground';
import { GameSession } from '../sessions/game-session';
import { StockfishEngine } from './stockfish-engine';

class EngineWorker {
  static instances: EngineWorker[] = [];
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  readonly postMessage = vi.fn<(command: string) => void>();
  readonly terminate = vi.fn();

  constructor(readonly url: URL) {
    EngineWorker.instances.push(this);
  }

  receive(line: string): void {
    this.onmessage?.(new MessageEvent('message', { data: line }));
  }

  boot(): void {
    this.receive('uciok');
    this.receive('readyok');
  }
}

const start = new Chess().fen();
const afterE4 = new Chess();
afterE4.move('e4');

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    }),
  });
  EngineWorker.instances = [];
  vi.stubGlobal('Worker', EngineWorker);
});

afterEach(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('StockfishEngine', () => {
  let engine: StockfishEngine;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [StockfishEngine] });
    engine = TestBed.inject(StockfishEngine);
  });

  it('loads lazily and waits for the UCI and readiness handshakes', () => {
    expect(EngineWorker.instances).toHaveLength(0);
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    expect(worker.url.pathname).toContain('/stockfish/stockfish-19-lite-single.js');
    expect(worker.postMessage.mock.calls).toEqual([['uci']]);
    worker.receive('uciok');
    expect(worker.postMessage.mock.calls.slice(-2)).toEqual([
      ['setoption name Hash value 16'],
      ['isready'],
    ]);
    worker.receive('readyok');
    expect(engine.ready()).toBe(true);
    expect(worker.postMessage.mock.calls.slice(-5)).toEqual([
      ['setoption name UCI_LimitStrength value false'],
      ['setoption name Skill Level value 20'],
      ['setoption name MultiPV value 1'],
      [`position fen ${start}`],
      ['go movetime 11111'],
    ]);
  });

  it.each([-1, 21, 1.5, NaN])('rejects invalid skill %s without starting a worker', (skill) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    engine.search(start, `fen ${start}`, skill);
    expect(engine.error()).toContain('Skill Level must be an integer between 0 and 20');
    expect(EngineWorker.instances).toHaveLength(0);
    expect(engine.busy()).toBe(false);
  });

  it("reports depth, SAN source moves, and evaluation from White's perspective", () => {
    engine.search(afterE4.fen(), `fen ${afterE4.fen()}`);
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('info depth 12 score cp 35 pv e7e5 g1f3');
    expect(engine.result()).toMatchObject({
      fen: afterE4.fen(),
      depth: 12,
      score: { type: 'cp', value: -35 },
      line: ['e7e5', 'g1f3'],
      bestMove: null,
    });
    worker.receive('info depth 13 score mate -3 pv e7e5');
    expect(engine.result()?.score).toEqual({ type: 'mate', value: 3 });
    worker.receive('bestmove e7e5 ponder g1f3');
    expect(engine.result()?.bestMove).toBe('e7e5');
    expect(engine.busy()).toBe(false);
  });

  it('randomly selects a lower-ranked candidate when candidate search is enabled', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.6);
    engine.search(start, `fen ${start}`, 0, 2);
    const worker = EngineWorker.instances[0];
    worker.boot();
    expect(worker.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 2');
    worker.receive('info depth 5 multipv 1 score cp 20 pv e2e4');
    worker.receive('info depth 5 multipv 2 score cp 10 pv d2d4');
    worker.receive('bestmove e2e4');
    expect(engine.result()?.bestMove).toBe('d2d4');
  });

  it.each([
    ['picks at random once every candidate reached the depth', [5, 5, 5], 'd2d4'],
    ['takes the best move if only some candidates reached the depth', [5, 5, 4], 'e2e4'],
    ['takes the best move if no candidate reached the depth', [4, 4, 4], 'e2e4'],
  ])('with a depth limit, %s', (_, [first, second, third], expected) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.4);
    engine.search(start, `fen ${start}`, 20, 3, true, 5);
    const worker = EngineWorker.instances[0];
    worker.boot();
    expect(worker.postMessage).toHaveBeenLastCalledWith('go depth 5 movetime 15000');
    worker.receive(`info depth ${first} multipv 1 score cp 20 pv e2e4`);
    worker.receive(`info depth ${second} multipv 2 score cp 10 pv d2d4`);
    worker.receive(`info depth ${third} multipv 3 score cp 5 pv g1f3`);
    worker.receive('bestmove e2e4');
    expect(engine.result()?.bestMove).toBe(expected);
  });

  it('accepts ten candidates and picks from all legal moves if there are fewer', () => {
    const corner = '7k/8/8/8/8/8/8/K7 w - - 0 1';
    vi.spyOn(Math, 'random').mockReturnValue(0.4);
    engine.search(corner, `fen ${corner}`, 20, 10, true, 3);
    const worker = EngineWorker.instances[0];
    worker.boot();
    ['a1a2', 'a1b1', 'a1b2'].forEach((move, index) =>
      worker.receive(`info depth 3 multipv ${index + 1} score cp 0 pv ${move}`));
    worker.receive('bestmove a1a2');
    expect(engine.result()?.bestMove).toBe('a1b1');
  });

  it('keeps three ranked analysis lines without randomizing the returned move', () => {
    const random = vi.spyOn(Math, 'random');
    engine.search(afterE4.fen(), `fen ${afterE4.fen()}`, 20, 3, false);
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('info depth 8 multipv 1 score cp 35 pv e7e5 g1f3');
    worker.receive('info depth 8 multipv 3 score mate -3 pv e7e6 d2d4');
    worker.receive('info depth 8 multipv 2 score cp 20 pv c7c5 g1f3');
    worker.receive('bestmove e7e5');
    expect(engine.result()).toMatchObject({
      score: { type: 'cp', value: -35 },
      line: ['e7e5', 'g1f3'],
      bestMove: 'e7e5',
      variations: [
        { rank: 1, score: { type: 'cp', value: -35 }, line: ['e7e5', 'g1f3'] },
        { rank: 2, score: { type: 'cp', value: -20 }, line: ['c7c5', 'g1f3'] },
        { rank: 3, score: { type: 'mate', value: 3 }, line: ['e7e6', 'd2d4'] },
      ],
    });
    expect(random).not.toHaveBeenCalled();
    engine.search(start, `fen ${start}`, 20, 3, false);
    expect(engine.result()).toBeNull();
    worker.receive('info depth 1 multipv 1 score cp 10 pv d2d4');
    expect(engine.result()?.variations).toHaveLength(1);
    expect(engine.result()?.variations[0].line).toEqual(['d2d4']);
  });

  it('drains stale bestmove replies and searches only the newest queued position', () => {
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    worker.boot();
    engine.search(afterE4.fen(), `fen ${afterE4.fen()}`, 2);
    const latest = new Chess();
    latest.move('d4');
    engine.search(latest.fen(), `fen ${latest.fen()}`, 7);
    expect(worker.postMessage.mock.calls.filter(([command]) => command === 'stop')).toHaveLength(1);
    worker.receive('info depth 5 score cp 100 pv e2e4');
    expect(engine.result()).toBeNull();
    worker.receive('bestmove e2e4');
    expect(engine.result()).toBeNull();
    expect(worker.postMessage.mock.calls.slice(-5)).toEqual([
      ['setoption name UCI_LimitStrength value false'],
      ['setoption name Skill Level value 7'],
      ['setoption name MultiPV value 1'],
      [`position fen ${latest.fen()}`],
      ['go movetime 11111'],
    ]);
    worker.receive('bestmove d7d5');
    expect(engine.result()).toMatchObject({ fen: latest.fen(), bestMove: 'd7d5' });
  });

  it('does not publish moves after switching off, including during loading', () => {
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    engine.stop();
    worker.boot();
    expect(worker.postMessage).not.toHaveBeenCalledWith('go movetime 11111');
    engine.search(start, `fen ${start}`);
    engine.stop();
    worker.receive('bestmove e2e4');
    expect(engine.result()).toBeNull();
    expect(engine.busy()).toBe(false);
  });

  it('reports load failures, terminates the worker, and supports a fresh retry', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    worker.onerror?.(new ErrorEvent('error'));
    expect(engine.error()).toContain('could not be loaded');
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(engine.busy()).toBe(false);
    engine.reset();
    engine.search(start, `fen ${start}`);
    expect(EngineWorker.instances).toHaveLength(2);
    EngineWorker.instances[1].boot();
    expect(engine.error()).toBe('');
    expect(engine.ready()).toBe(true);
  });

  it('reports startup and search timeouts instead of waiting indefinitely', () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    engine.search(start, `fen ${start}`);
    vi.advanceTimersByTime(30000);
    expect(engine.error()).toContain('initialization timed out');
    engine.reset();
    engine.search(start, `fen ${start}`);
    EngineWorker.instances[1].boot();
    vi.advanceTimersByTime(22222);
    expect(engine.error()).toContain('did not finish');
    expect(EngineWorker.instances[1].terminate).toHaveBeenCalledOnce();
  });

  it('reports illegal engine output instead of passing it to the board', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('bestmove e2e5');
    expect(engine.error()).toContain('Invalid move');
    expect(engine.result()).toBeNull();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('terminates its worker when the owning component is destroyed', () => {
    engine.search(start, `fen ${start}`);
    const worker = EngineWorker.instances[0];
    TestBed.resetTestingModule();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});

describe('Stockfish playground integration', () => {
  let fixture: ComponentFixture<PlayGround>;
  let playground: PlayGround;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PlayGround] }).compileComponents();
    fixture = TestBed.createComponent(PlayGround);
    fixture.componentRef.setInput('computerGame', true);
    playground = fixture.componentInstance;
    playground.engineSideChosen.set(true);
    await fixture.whenStable();
  });

  it.each(['w', 'b'] as const)('asks for a side before starting as %s', async (color) => {
    playground.engineSideChosen.set(false);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const dialog = element.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBe(true);
    expect(EngineWorker.instances).toHaveLength(0);
    playground.select('e2');
    playground.select('e4');
    expect(playground.moveHistory()).toEqual([]);
    expect(element.querySelector<HTMLButtonElement>('.square')?.disabled).toBe(true);
    const buttons = dialog.querySelectorAll<HTMLButtonElement>('button');
    const strength = dialog.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(strength.min).toBe('1');
    expect(strength.max).toBe('10');
    expect(dialog.querySelector('app-engine-strength')).not.toBeNull();
    expect(strength.value).toBe('1');
    strength.value = '3';
    strength.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(strength.getAttribute('aria-valuetext')).toBe('3 – Apprentice');
    expect(dialog.textContent).toContain('Apprentice');
    expect(dialog.textContent).toContain('Makes frequent mistakes');
    buttons[color === 'w' ? 0 : 1].click();
    await fixture.whenStable();
    expect(element.querySelector('dialog')).toBeNull();
    expect(playground.playerColor()).toBe(color);
    expect(playground.engineStrength()).toBe(3);
    expect(playground.flipped()).toBe(color === 'b');
    expect(playground.engineMode()).toBe('opponent');
    expect(playground.engineTurn()).toBe(color === 'b');
    expect(EngineWorker.instances).toHaveLength(color === 'b' ? 1 : 0);
  });

  it.each([
    [1, 3],
    [2, 5],
    [3, 8],
    [4, 10],
    [5, 12],
    [6, 15],
    [7, 18],
    [8, 20],
    [9, 25],
    [10, 27],
  ])(
    'applies strength %s to opponent searches and preserves it on restart',
    async (level, depth) => {
      playground.startEngineGame('b', level);
      await fixture.whenStable();
      const worker = EngineWorker.instances[0];
      worker.boot();
      expect(worker.postMessage).toHaveBeenCalledWith('setoption name Skill Level value 20');
      expect(worker.postMessage).toHaveBeenCalledWith(`setoption name MultiPV value ${11 - level}`);
      expect(worker.postMessage).toHaveBeenCalledWith(
        'setoption name UCI_LimitStrength value false',
      );
      expect(worker.postMessage).toHaveBeenLastCalledWith(
        `go depth ${depth} movetime 15000`,
      );
      worker.receive('bestmove e2e4');
      await fixture.whenStable();
      playground.restart();
      await fixture.whenStable();
      expect(playground.engineStrength()).toBe(level);
      worker.receive('bestmove e2e4');
      expect(worker.postMessage).toHaveBeenLastCalledWith(
        `go depth ${depth} movetime 15000`,
      );
    },
  );

  it('limits only the level-one opponent to depth three, not its analysis', async () => {
    playground.startEngineGame('b', 1);
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const [opponent, analysis] = EngineWorker.instances;
    opponent.boot();
    analysis.boot();

    expect(opponent.postMessage).toHaveBeenLastCalledWith('go depth 3 movetime 15000');
    expect(analysis.postMessage).toHaveBeenLastCalledWith('go movetime 11111');
  });

  it('inserts analysis lines as variations without leaving the position', async () => {
    fixture.componentRef.setInput('computerGame', false);
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('info depth 10 multipv 1 score cp 24 pv e2e4 e7e5 g1f3');
    worker.receive('info depth 10 multipv 2 score cp 10 pv d2d4 d7d5');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const searches = worker.postMessage.mock.calls.length;
    const insert = async (index: number) => {
      element.querySelectorAll<HTMLButtonElement>('.insert-line')[index].click();
      await fixture.whenStable();
    };

    await insert(0);
    await insert(1);
    await insert(1);

    expect(playground.game.pgn()).toContain('1. e4 (1. d4 d5) 1... e5 2. Nf3 *');
    expect(playground.game.cursor()).toBe(0);
    expect(element.querySelector('.variation-row')?.textContent).toContain('d4');
    expect(worker.postMessage.mock.calls).toHaveLength(searches);
  });

  it('offers no line insertion during a game against the engine', async () => {
    playground.startEngineGame('b');
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const [, analysis] = EngineWorker.instances;
    analysis.boot();
    analysis.receive('info depth 10 multipv 1 score cp 24 pv e2e4 e7e5');
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.variation')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.insert-line')).toBeNull();
  });

  it('pages the analysis without restarting the opponent search', async () => {
    playground.startEngineGame('b', 1);
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const [opponent, analysis] = EngineWorker.instances;
    opponent.boot();
    analysis.boot();
    const opponentCommands = opponent.postMessage.mock.calls.length;

    fixture.nativeElement.querySelector('.analysis-summary .next-lines').click();
    await fixture.whenStable();
    analysis.receive('bestmove d2d4');

    expect(analysis.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 9');
    expect(opponent.postMessage.mock.calls).toHaveLength(opponentCommands);
  });

  it('uses a separate full-strength analysis search during weakened opponent play', async () => {
    playground.startEngineGame('b', 1);
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    expect(EngineWorker.instances).toHaveLength(2);
    const [opponent, analysis] = EngineWorker.instances;
    opponent.boot();
    analysis.boot();
    expect(opponent.postMessage).toHaveBeenCalledWith('setoption name Skill Level value 20');
    expect(analysis.postMessage).toHaveBeenCalledWith('setoption name Skill Level value 20');
    expect(analysis.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 3');
    expect(opponent.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 10');
    analysis.receive('info depth 12 multipv 1 score cp 28 pv d2d4 d7d5');
    analysis.receive('info depth 12 multipv 2 score cp 20 pv e2e4 e7e5');
    analysis.receive('info depth 12 multipv 3 score cp 10 pv g1f3 g8f6');
    analysis.receive('bestmove d2d4');
    await fixture.whenStable();
    expect(playground.moveHistory()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('+0.28');
    expect(fixture.nativeElement.querySelector('.analysis-summary').textContent).toContain(
      '1.Nf3 Nf6',
    );
    opponent.receive('bestmove e2e4');
    await fixture.whenStable();
    expect(playground.moveHistory()[0].white).toBe('e4');
    expect(opponent.postMessage).toHaveBeenCalledWith('go depth 3 movetime 15000');
  });

  it.each(['escape', 'back'])('returns to the menu via %s in the side dialog', async (action) => {
    playground.engineSideChosen.set(false);
    await fixture.whenStable();
    const back = vi.fn();
    playground.back.subscribe(back);
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    if (action === 'escape') dialog.dispatchEvent(new Event('cancel'));
    else dialog.querySelectorAll<HTMLButtonElement>('button')[2].click();
    expect(back).toHaveBeenCalledOnce();
    expect(EngineWorker.instances).toHaveLength(0);
  });

  it('keeps local two-player play and engine loading opt-in', () => {
    expect(EngineWorker.instances).toHaveLength(0);
    playground.select('e2');
    playground.select('e4');
    playground.select('e7');
    playground.select('e5');
    expect(playground.moveHistory()[0]).toEqual({ number: 1, white: 'e4', black: 'e5' });
  });

  it('keeps analysis always enabled in Create and disallows computer play', async () => {
    fixture.componentRef.setInput('computerGame', false);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('app-engine-side-dialog')).toBeNull();
    expect(element.textContent).not.toContain('Play as White');
    expect(element.textContent).not.toContain('Play as Black');
    expect(element.textContent).not.toContain('Engine off');
    expect(element.querySelector('.analyse-position')).toBeNull();
    expect(playground.engineMode()).toBe('analysis');
    expect(playground.engineAnalysis()).toBe(true);
    playground.startEngineGame('b');
    expect(playground.engineMode()).toBe('analysis');
    playground.setEngineMode('opponent');
    expect(playground.engineMode()).toBe('analysis');
    playground.setEngineMode('off');
    expect(playground.engineMode()).toBe('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('bestmove e2e4');
    await fixture.whenStable();
    expect(playground.moveHistory()).toEqual([]);
    playground.select('e2');
    playground.select('e4');
    await fixture.whenStable();
    expect(worker.postMessage).toHaveBeenCalledWith(`position ${playground.game.enginePosition()}`);
    worker.receive('bestmove e7e5');
    await fixture.whenStable();
    expect(playground.moveHistory()[0].black).toBe('');
    playground.restart();
    await fixture.whenStable();
    expect(element.textContent).not.toContain('Play as White');
    expect(playground.engineMode()).toBe('analysis');
  });

  it('shows analysis without automatically playing the suggested move', async () => {
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('info depth 10 score cp 24 pv e2e4 e7e5');
    worker.receive('bestmove e2e4');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('+0.24');
    expect(fixture.nativeElement.querySelector('.analysis-summary .variation').textContent).toContain(
      '1.e4 e5',
    );
    expect(playground.moveHistory()).toEqual([]);
    expect(
      worker.postMessage.mock.calls.filter(([command]) => command.startsWith('go ')),
    ).toHaveLength(1);
  });

  it('shows three SAN lines in the analysis summary', async () => {
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    expect(worker.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 3');
    worker.receive('info depth 10 multipv 1 score cp 24 pv e2e4 e7e5');
    worker.receive('info depth 10 multipv 2 score cp -15 pv d2d4 d7d5');
    worker.receive('info depth 10 multipv 3 score mate -3 pv g1f3 g8f6');
    worker.receive('bestmove e2e4');
    await fixture.whenStable();
    const summary: HTMLElement = fixture.nativeElement.querySelector('.analysis-summary');
    const lines = [...summary.querySelectorAll('.variation')].map((line) =>
      line.childNodes[0].textContent?.trim(),
    );
    expect(lines).toEqual([
      '1) (+0.24) 1.e4 e5',
      '2) (-0.15) 1.d4 d5',
      '3) (Mate in 3 for Black) 1.Nf3 Nf6',
    ]);
    expect(summary.textContent).toContain('(White): +0.24');
    expect(playground.moveHistory()).toEqual([]);
  });

  it('pages through nine lines and starts over for a new position', async () => {
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    const summary: HTMLElement = fixture.nativeElement.querySelector('.analysis-summary');
    const next = async () => {
      summary.querySelector<HTMLButtonElement>('.next-lines')!.click();
      await fixture.whenStable();
    };
    const shown = () =>
      Array.from(summary.querySelectorAll('.variation'), (line) =>
        line.childNodes[0].textContent?.trim().split(' ').at(-1),
      );
    const moves = ['e2e4', 'd2d4', 'g1f3', 'c2c4', 'g2g3', 'b2b3', 'f2f4', 'b1c3', 'e2e3'];

    await next();
    worker.receive('bestmove e2e4'); // ends the stopped three-line search
    expect(worker.postMessage).toHaveBeenCalledWith('setoption name MultiPV value 9');
    moves.forEach((move, index) =>
      worker.receive(`info depth 10 multipv ${index + 1} score cp ${20 - index} pv ${move}`),
    );
    await fixture.whenStable();
    expect(shown()).toEqual(['1.c4', '1.g3', '1.b3']);
    expect(summary.querySelector('.variation')?.textContent).toContain('4) (');

    const searches = worker.postMessage.mock.calls.length;
    await next();
    expect(shown()).toEqual(['1.f4', '1.Nc3', '1.e3']);
    await next();
    expect(shown()).toEqual(['1.e4', '1.d4', '1.Nf3']);
    expect(worker.postMessage.mock.calls).toHaveLength(searches);

    playground.select('e2');
    playground.select('e4');
    await fixture.whenStable();
    worker.receive('bestmove e2e4');
    expect(worker.postMessage).toHaveBeenLastCalledWith('go movetime 11111');
    expect(worker.postMessage.mock.calls.slice(searches)).toContainEqual([
      'setoption name MultiPV value 3',
    ]);
  });

  it('provides each variation with a focusable tooltip containing at most 16 SAN moves', async () => {
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive(
      'info depth 20 multipv 1 score cp 24 pv e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3',
    );
    worker.receive('info depth 20 multipv 2 score cp -15 pv d2d4 d7d5');
    await fixture.whenStable();

    const variations: NodeListOf<HTMLElement> =
      fixture.nativeElement.querySelectorAll('.analysis-summary .variation');
    expect(variations).toHaveLength(2);
    const first = variations[0];
    const tooltip = first.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(first.tabIndex).toBe(0);
    expect(first.getAttribute('aria-describedby')).toBe(tooltip.id);
    expect(first.childNodes[0].textContent).toContain('1.e4 e5 2.Nf3');
    expect(first.querySelector('.variation-extra')?.textContent?.trim()).toBe('Nc6 3.Bb5 a6 4.Ba4');
    expect(tooltip.textContent?.trim()).toBe(
      '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O',
    );
    const secondTooltip = variations[1].querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(variations[1].getAttribute('aria-describedby')).toBe(secondTooltip.id);
    expect(secondTooltip.id).not.toBe(tooltip.id);
    expect(secondTooltip.textContent?.trim()).toBe('1.d4 d5');
  });

  it.each([
    {
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 12',
      moves: 'e2e4 e7e5 g1f3 b8c6 f1b5',
      preview: '12.e4 e5 13.Nf3',
      full: '12.e4 e5 13.Nf3 Nc6 14.Bb5',
    },
    {
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 12',
      moves: 'e7e5 g1f3 b8c6 f1b5 a7a6',
      preview: '12... e5 13.Nf3 Nc6',
      full: '12... e5 13.Nf3 Nc6 14.Bb5 a6',
    },
  ])('numbers preview and tooltip from the position: $fen', async ({ fen, moves, preview, full }) => {
    playground.game.loadPgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`);
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive(`info depth 10 multipv 1 score cp 24 pv ${moves}`);
    await fixture.whenStable();

    const variation: HTMLElement = fixture.nativeElement.querySelector('.analysis-summary .variation');
    expect(variation.childNodes[0].textContent).toContain(preview);
    expect(variation.querySelector('[role="tooltip"]')?.textContent?.trim()).toBe(full);
  });

  it('shows engine errors and retries from the panel without changing the board', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    playground.setEngineMode('analysis');
    await fixture.whenStable();
    EngineWorker.instances[0].onerror?.(new ErrorEvent('error'));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.analysis-summary [role="alert"]')?.textContent).toContain(
      'could not be loaded',
    );
    const retry = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Retry analysis',
    )!;
    retry.click();
    await fixture.whenStable();
    expect(EngineWorker.instances).toHaveLength(2);
    EngineWorker.instances[1].boot();
    EngineWorker.instances[1].receive('bestmove e2e4');
    await fixture.whenStable();
    expect(element.querySelector('.analysis-summary [role="alert"]')).toBeNull();
    expect(playground.moveHistory()).toEqual([]);
  });

  it('shows engine errors and offers a retry even when the analysis is hidden', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    playground.startEngineGame('b');
    await fixture.whenStable();
    EngineWorker.instances[0].onerror?.(new ErrorEvent('error'));
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelector('.analysis-summary')).toBeNull();
    expect(element.querySelector('.board-column p[role="alert"]')?.textContent).toContain(
      'could not be loaded',
    );
    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.trim() === 'Retry engine')!
      .click();
    await fixture.whenStable();

    expect(EngineWorker.instances).toHaveLength(2);
    expect(element.querySelector('.board-column p[role="alert"]')?.textContent ?? null).toBeNull();
  });

  it.each(['w', 'b'] as const)(
    'keeps analysis enabled when starting an engine game as %s',
    async (color) => {
      playground.setEngineMode('analysis');
      playground.startEngineGame(color);
      await fixture.whenStable();
      expect(playground.engineMode()).toBe('opponent');
      expect(playground.engineAnalysis()).toBe(true);
      const worker = EngineWorker.instances[0];
      worker.boot();
      if (color === 'b') {
        worker.receive('bestmove e2e4');
        await fixture.whenStable();
        worker.receive('info depth 10 score cp -15 pv e7e5 g1f3');
        worker.receive('bestmove e7e5');
      } else {
        worker.receive('info depth 10 score cp 24 pv e2e4 e7e5');
        worker.receive('bestmove e2e4');
      }
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('(White):');
      expect(fixture.nativeElement.querySelector('.analysis-summary .variation')).not.toBeNull();
      expect(playground.engineTurn()).toBe(false);
      expect(playground.moveHistory()).toHaveLength(color === 'b' ? 1 : 0);
      if (color === 'b') expect(playground.moveHistory()[0].black).toBe('');
    },
  );

  it('toggles analysis during an engine game without stopping the opponent', async () => {
    playground.startEngineGame('w');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const menu = element.querySelector<HTMLDetailsElement>('app-game-controls details')!;
    const analyse = Array.from(menu.querySelectorAll<HTMLButtonElement>('.game-menu-actions button')).find(
      (button) => button.textContent?.trim() === 'Analyse position',
    )!;
    expect(element.querySelector('.analysis-summary')).toBeNull();
    expect(analyse).toBeDefined();
    expect(element.querySelector('.analysis-row .analyse-position')).toBeNull();
    expect(element.querySelector('app-stockfish-panel')?.textContent).not.toContain(
      'Analyse position',
    );
    menu.querySelector('summary')!.click();
    analyse.click();
    await fixture.whenStable();
    expect(menu.open).toBe(false);
    const summary = element.querySelector<HTMLElement>('.analysis-summary')!;
    expect(summary).not.toBeNull();
    expect(analyse.getAttribute('aria-pressed')).toBe('true');
    expect(playground.engineMode()).toBe('opponent');
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('info depth 10 score cp 24 pv e2e4 e7e5');
    worker.receive('bestmove e2e4');
    await fixture.whenStable();
    expect(playground.moveHistory()).toEqual([]);
    expect(summary.textContent).toContain('+0.24');
    expect(summary.querySelector('.variation')?.textContent).toContain('1.e4 e5');
    expect(element.querySelector('app-stockfish-panel')?.textContent).not.toContain(
      'Evaluation (White):',
    );
    menu.querySelector('summary')!.click();
    analyse.click();
    await fixture.whenStable();
    expect(analyse.getAttribute('aria-pressed')).toBe('false');
    expect(element.querySelector('.analysis-row')).toBeNull();
    expect(element.textContent).not.toContain('Evaluation (White):');
    expect(playground.engineMode()).toBe('opponent');
    playground.select('e2');
    playground.select('e4');
    await fixture.whenStable();
    worker.receive('bestmove e7e5');
    await fixture.whenStable();
    expect(playground.moveHistory()[0]).toEqual({ number: 1, white: 'e4', black: 'e5' });
    playground.setEngineMode('off');
    expect(playground.engineAnalysis()).toBe(false);
  });

  it('plays as Black after the human move and prevents input during engine turns', async () => {
    playground.startEngineGame('w');
    await fixture.whenStable();
    expect(EngineWorker.instances).toHaveLength(0);
    playground.select('e2');
    playground.select('e4');
    await fixture.whenStable();
    expect(playground.engineTurn()).toBe(true);
    playground.select('d7');
    expect(playground.selected()).toBeNull();
    expect(fixture.nativeElement.querySelector('.square').disabled).toBe(true);
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('bestmove e7e5');
    await fixture.whenStable();
    expect(playground.moveHistory()[0]).toEqual({ number: 1, white: 'e4', black: 'e5' });
    expect(playground.engineTurn()).toBe(false);
    expect(fixture.nativeElement.querySelector('.square').disabled).toBe(false);
  });

  it('plays the first move as White and restarts with the selected human side', async () => {
    playground.startEngineGame('b');
    await fixture.whenStable();
    expect(playground.flipped()).toBe(true);
    const worker = EngineWorker.instances[0];
    worker.boot();
    worker.receive('bestmove e2e4');
    await fixture.whenStable();
    expect(playground.moveHistory()[0].white).toBe('e4');
    playground.restart();
    await fixture.whenStable();
    expect(playground.playerColor()).toBe('b');
    expect(playground.engineTurn()).toBe(true);
    expect(playground.moveHistory()).toEqual([]);
  });

  it('rejects stale engine moves after restart or switching off', async () => {
    playground.startEngineGame('w');
    playground.select('e2');
    playground.select('e4');
    const old = playground.game.position();
    await fixture.whenStable();
    playground.restart();
    playground.playEngineMove({ fen: old, move: 'e7e5' });
    expect(playground.moveHistory()).toEqual([]);
    playground.setEngineMode('off');
    playground.playEngineMove({ fen: start, move: 'e2e4' });
    expect(playground.moveHistory()).toEqual([]);
  });

  it('handles engine promotion, castling, and game-over positions', async () => {
    playground.setEngineMode('opponent');
    playground.playerColor.set('b');
    const load = (fen: string) => playground.game.loadPgn(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`);
    load('7k/P7/8/8/8/8/8/7K w - - 0 1');
    playground.playEngineMove({ fen: playground.game.position(), move: 'a7a8n' });
    expect(playground.game.get('a8')?.type).toBe('n');
    expect(playground.gameOver()).toBe(true);
    load('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    playground.playEngineMove({ fen: playground.game.position(), move: 'e1g1' });
    expect(playground.game.get('f1')?.type).toBe('r');
    load('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    await fixture.whenStable();
    expect(playground.gameOver()).toBe(true);
    expect(EngineWorker.instances).toHaveLength(0);
  });

  it('analyses an opened saved game but hides the analysis during training', async () => {
    fixture.componentRef.setInput('computerGame', false);
    fixture.componentRef.setInput('openedGame', { pgn: '1. e4 e5 *' });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-stockfish-panel').textContent).not.toContain(
      'Play as White',
    );
    const worker = EngineWorker.instances[0];
    worker.boot();
    playground.game.navigate(1);
    await fixture.whenStable();
    worker.receive('bestmove e2e4');
    expect(worker.postMessage).toHaveBeenCalledWith(`position fen ${start} moves e2e4`);
    fixture.componentRef.setInput('trainingFolder', {
      id: 'folder',
      name: 'Opening',
      color: 'w',
      games: [{ id: 'game', name: 'Line', pgn: '1. e4 e5 *' }],
    });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.analysis-summary')).toBeNull();
    expect(playground.stockfishPanel()!.engine.busy()).toBe(false);
    expect(playground.engineMode()).toBe('off');
  });

  it('preserves the full UCI move history for repetition-aware engine searches', () => {
    const game = new GameSession();
    game.move('g1', 'f3');
    game.move('g8', 'f6');
    game.move('f3', 'g1');
    game.move('f6', 'g8');
    expect(game.enginePosition()).toBe(`fen ${start} moves g1f3 g8f6 f3g1 f6g8`);
    game.reset();
    expect(game.enginePosition()).toBe(`fen ${start}`);
  });
});
