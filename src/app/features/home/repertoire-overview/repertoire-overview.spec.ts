import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { RepertoireOverview } from './repertoire-overview';
import { GameFolder } from '../../../core/library/game-folder';
import { GameLibrary } from '../../../core/library/game-library';

describe('RepertoireOverview', () => {
  async function render(list: () => Promise<GameFolder[]>) {
    TestBed.configureTestingModule({ providers: [{ provide: GameLibrary, useValue: { list } }] });
    const fixture = TestBed.createComponent(RepertoireOverview);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('lists folders and only allows practising folders with games', async () => {
    const folders: GameFolder[] = [
      { id: 'a', name: 'Italian', color: 'w', games: [{ id: 'g', name: 'Main', pgn: '1. e4 *' }] },
      { id: 'b', name: 'Sicilian', color: 'b', games: [] },
    ];
    const { fixture, element } = await render(async () => folders);
    const practise = vi.fn();
    fixture.componentInstance.practise.subscribe(practise);
    const rows = Array.from(element.querySelectorAll('li'), (row) =>
      row.querySelector('.info p')!.textContent!.replace(/\s+/g, ' ').trim(),
    );
    const buttons = element.querySelectorAll<HTMLButtonElement>('.practise');

    expect(rows).toEqual(['White · 1 variation', 'Black · 0 variations']);
    expect(buttons[1].disabled).toBe(true);
    buttons[0].click();
    expect(practise).toHaveBeenCalledExactlyOnceWith(folders[0]);
  });

  it('shows an empty state', async () => {
    const { element } = await render(async () => []);
    expect(element.textContent).toContain('No repertoires yet.');
  });

  it('reports a failed load instead of an empty list', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { element } = await render(async () => {
      throw new Error('A saved folder has invalid data.');
    });

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('invalid data');
    expect(element.textContent).not.toContain('No repertoires yet.');
    log.mockRestore();
  });
});
