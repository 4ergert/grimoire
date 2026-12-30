import { TrainingSession } from '../../features/board/sessions/training-session';
import { EXAMPLE_FOLDER } from './example-folder';

describe('Example folder', () => {
  it('only has legal moves and can be practised with every variation', () => {
    const session = new TrainingSession();
    session.start(EXAMPLE_FOLDER.games, EXAMPLE_FOLDER.color);

    expect(session.lineCount()).toBe(7);
  });
});
