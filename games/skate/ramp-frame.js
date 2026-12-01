// The riding surface follows the same profile that moves the board.
// Build the structure beneath it from the low end towards the coping.
import { kickerHeight } from './world.js';

export function rampFrame(piece, corner, lumber, hardware, box, beam) {
  const width = piece.w / 2 - 0.12;
  const length = piece.l - 0.16;
  const count = Math.max(2, Math.ceil(length / 1.15));
  const stations = [];
  for (let i = 0; i <= count; i += 1) {
    const u = -length / 2 + i * length / count;
    const t = (u + piece.l / 2) / piece.l;
    let height = piece.h;
    if (piece.type === 'kicker') height = kickerHeight(piece.h, t);
    stations.push({ u, height: Math.max(0.018, height - 0.115) });
  }
  function board(a, b, breadth, depth) {
    lumber.add(box, beam(a, b, breadth, depth), '#97795c', 0.12, 1.4);
  }
  for (const [i, station] of stations.entries()) {
    const { u, height } = station;
    if (height < 0.12) continue;
    board(corner(piece, u, -width, height), corner(piece, u, width, height), 0.09, 0.105);
    for (const v of [-width, 0, width]) {
      const top = corner(piece, u, v, height - 0.04);
      board(corner(piece, u, v, 0.015), top, 0.09, 0.095);
      if (i === 0) continue;
      const previous = stations[i - 1];
      board(corner(piece, previous.u, v, previous.height), corner(piece, u, v, height), 0.09, 0.14);
      if (v !== 0 && height > 0.43) {
        board(corner(piece, previous.u, v, 0.07), top, 0.06, 0.08);
      }
    }
  }
  if (piece.type !== 'kicker') return;
  // A thin galvanized threshold bridges the asphalt and the first sheet.
  const at = -piece.l / 2 + 0.18;
  const lift = kickerHeight(piece.h, 0.18 / piece.l) + 0.014;
  const a = corner(piece, at, -piece.w / 2, lift);
  const b = corner(piece, at, piece.w / 2, lift);
  hardware.add(box, beam(a, b, 0.022, 0.36), '#92979a');
}
