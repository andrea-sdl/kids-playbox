// Light from all around. A bright (HDR) picture of everything that can be
// seen from one spot lights each surface and shows in anything shiny, so
// objects take on the colors of the place they are in.

import * as THREE from '../vendor/three/three.min.js';

// Until the first picture is taken, plain light of this `color` stands in.
// Returns a function that takes the picture from `position`, out to `far`
// meters, without the things in `hidden`.
export function surroundings(renderer, scene, color) {
  const generator = new THREE.PMREMGenerator(renderer);
  const plain = new THREE.Scene();
  plain.background = new THREE.Color(color);
  let picture = null;

  function use(next) {
    picture?.dispose();
    picture = next;
    scene.environment = next.texture;
  }

  use(generator.fromScene(plain));
  return function take(position, far, hidden = []) {
    const shown = hidden.filter((object) => object.visible);
    shown.forEach((object) => { object.visible = false; });
    try {
      use(generator.fromScene(scene, 0.03, 0.1, far, { position }));
    } finally {
      shown.forEach((object) => { object.visible = true; });
    }
  };
}
