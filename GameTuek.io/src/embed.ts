import { createGame } from './game';
(window as unknown as { TuekCreateGame: typeof createGame }).TuekCreateGame = createGame;
