import { tr } from '../i18n/i18n';
import { GameFolder } from './game-folder';

/** Built into the app, so that everyone, guests included, can try the training. It cannot be changed. */
export const EXAMPLE_FOLDER: GameFolder = {
  id: 'example',
  name: tr('Example: Stopping the Scholar’s Mate'),
  color: 'b',
  example: true,
  games: [
    {
      id: 'example-game',
      name: '1. e4 e5 2. Qh5',
      pgn: `1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. Qb3
        (5. Ne2 d6 6. a3 Bg7 7. h3 Be6 8. Bxe6 fxe6 9. O-O Rf8 10. d3 Qe7 11. Qe3 Nh5 12. Nd2 Nf4)
        (5. c3 Na5 6. Bb5 a6 7. Ba4 b5 8. Bc2 Bg7 9. d3 d5 10. Bg5 dxe4 11. dxe4 Nc4 12. Nd2 Nxb2 13. Rb1 Na4)
        (5. Nc3 Nd4 6. Qd1 c6 7. Be2 Bg7 8. Nf3 O-O 9. d3 d5 10. O-O Re8 11. a4 a5 12. h3 h6)
        (5. Bb3 Nd4 6. Qg3 d6 7. d3 Nh5 8. Qg5 f6 9. Qd2 Nf4 10. g3 Nfe6 11. f4 Nc5 12. Qf2 Ncxb3)
        (5. d3 Nd4 6. Qd1 d5 7. exd5 b5 8. Bb3 a5 9. c3 a4 10. Bg5 axb3 11. cxd4 bxa2 12. Nc3 Be7)
        (5. g4 Nd4 6. Qd1 d5 7. Be2 dxe4 8. Nc3 h6 9. d3 Nxe2 10. Qxe2 Bxg4 11. f3 exd3 12. Qxe5+ Be6 13. Nb5)
        5... Nd4 6. Bxf7+ Ke7 7. Qc4 b5 8. Qd3 Kxf7 9. Nf3 Nxf3+ 10. Qxf3 d5 11. d3 c6 12. Bg5 Bg7
        13. O-O Re8 14. Nd2 h6 15. Bxf6 Qxf6 *`,
    },
  ],
};
