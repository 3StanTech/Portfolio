// The sky and the black hole start together: the stars ask the hole where its rims are.
// site.js imports this file on its own so the page's controls never wait for the decoration.
import { starfield } from './galaxy.js';
import { startHole } from './hole.js';

export function startSky(canvas) {
  const hole = startHole();
  if (canvas) starfield(canvas, hole);
}
