import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PIECES, checkTrack, trackPoints } from '../games/drive/tracks.js';
import { ROAD_WIDTH, sampleTrack } from '../games/drive/world.js';

// The plain way to find where a road runs into itself: compare every third
// sample with every third one at least 60 m further along. Too slow for the
// builder on long tracks, but easy to trust.
function slowCrossing(pieces) {
  const { samples } = sampleTrack(trackPoints(pieces));
  const count = samples.length;
  const apart = 30;
  for (let i = 0; i < count; i += 3) {
    for (let j = i + apart; j < count - apart + i; j += 3) {
      const a = samples[i];
      const b = samples[j % count];
      if (Math.hypot(a.x - b.x, a.z - b.z) < ROAD_WIDTH * 1.6) {
        return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      }
    }
  }
  return null;
}

function assertSameCrossing(pieces) {
  const spot = slowCrossing(pieces);
  const check = checkTrack(pieces);
  assert.equal(check.problem, spot ? 'crossing' : null, pieces);
  assert.deepEqual(check.spot, spot, pieces);
  return check;
}

// The same "random" tracks on every run.
function randomTracks(count) {
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, () => {
    const length = 4 + Math.floor(random() * 50);
    let pieces = '';
    while (pieces.length < length) {
      pieces += random() < 0.7 ? 'S' : 'LR'[Math.floor(random() * 2)];
    }
    return pieces;
  });
}

test('crossings are found in the same place as by comparing the whole road', () => {
  const checks = randomTracks(300).map(assertSameCrossing);
  const crossings = checks.filter((check) => check.problem === 'crossing').length;
  assert.ok(crossings > 50 && crossings < 250, `a mix of good and crossing tracks (${crossings} cross)`);
});

test('crossings are found wherever the road meets itself', () => {
  const crossing = [
    'SSSSSSRRRRRRSSSSSS', // back across its own start
    'SSSSSSLLLLLLSSSSSS', // the same on the other side
    'RRRRRRRRRRRR', // round and round
    'SSSSRRRRSSSSSSSSRRRRSSSSSSRRSS', // over the start line from behind
    'SLSRSSRSSLSS', // only seen when comparing on past the start line
    'SSLSSSRSSSSRL', // the same
    `${'S'.repeat(40)}RRRRRRSSSSSS`, // far from the start
    `${'S'.repeat(10)}LLLL${'S'.repeat(40)}LLLLLLSSSSSS`, // far on the negative side
  ];
  crossing.forEach((pieces) => assert.equal(assertSameCrossing(pieces).problem, 'crossing', pieces));
  // Neighboring stretches, and the join at the start line, don't count.
  const fine = ['S', 'SSSSRRSSRRSSSSRRSSRR', 'SSSSLLSSLLSSSSLLSSLL', 'RRRRRRRR', 'SSSSRRRRSSSSRRRR'];
  fine.forEach((pieces) => assert.equal(assertSameCrossing(pieces).problem, null, pieces));
});

test('the longest track allowed can be checked', () => {
  const side = 'S'.repeat(MAX_PIECES / 2 - 4);
  assert.ok(checkTrack(`${side}RRRR${side}RRRR`).ok);
  // The road turns back over itself only at the far end.
  const crossing = checkTrack(`${'S'.repeat(MAX_PIECES - 12)}RRRRRRSSSSSS`);
  assert.equal(crossing.problem, 'crossing');
  assert.ok(crossing.spot.x > 100000);
});
