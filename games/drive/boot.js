// Starts the game only if this browser can draw 3D.
import './strings.js';
import { startWith3D } from '../../shared/webgl.js';

export const ready = startWith3D(() => import('./drive.js')).then((game) => game.ready);
