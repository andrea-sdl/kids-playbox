// The three towers rise, descend and rise again. Each landing leaves space
// for a running start. Heights are measured from the top of the playfield.
const towers = [
  [268, 256, 239, 250, 230, 245, 223],
  [259, 234, 218, 239, 217, 232, 208, 225],
  [258, 237, 214, 234, 208, 230, 208, 193, 215],
];
export const pace = 158;
export function buildTower(chapter, difficulty) {
  let x = 0;
  return towers[chapter].map((y, i, heights) => {
    let width = 115 + ((i * 23 + chapter * 9) % 40) - difficulty * 7;
    if (i === 0) width = 180;
    if (i === heights.length - 1) width = 165;
    const gap = 26 + difficulty * 16 + ((i * 9 + chapter * 7) % 17);
    const ledge = {
      x,
      y,
      width,
      checkpoint: i > 0 && i % 3 === 0,
      note: i > 0 && i < heights.length - 1,
      bat: difficulty > 0 && i > 0 && i % 3 === 2,
      lift: chapter === 2 && i % 3 === 2,
    };
    x += width + gap;
    return ledge;
  });
}
export function ledgeY(ledge, time) {
  if (!ledge.lift) return ledge.y;
  return ledge.y + Math.sin(time * 1.6 + ledge.x * 0.02) * 9;
}
export function crossing(player, previousY, platforms, time) {
  if (player.vy < 0) return -1;
  return platforms.findIndex((ledge) => {
    const top = ledgeY(ledge, time);
    return (
      player.x + 4 >= ledge.x &&
      player.x - 4 <= ledge.x + ledge.width &&
      previousY <= top + 3 &&
      player.y >= top - 0.2
    );
  });
}

// The first and last ledges can sit under the side buttons in a short,
// wide view. Give the camera room beyond each end without changing physics.
export function followRunner(x, end, width, wideTouch) {
  const edgeRoom = wideTouch ? width * 0.26 : 0;
  return Math.max(wideTouch ? -edgeRoom : 0, Math.min(x - width * 0.31, Math.max(0, end - width) + edgeRoom));
}
