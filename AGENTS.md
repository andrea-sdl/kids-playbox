# Rendering changes

Run the affected Node tests. For adaptive quality and city scenery, include
`node --test tests/frame-quality.test.js tests/drive-planter.test.js`.
Check both sustained performance and recovery after slow frames. For overlapping
surfaces, check transformed geometry at several orientations.

Verify visible changes in a real ride with the affected scene and camera angles.
A geometry test alone cannot establish that flicker is gone on a device.
