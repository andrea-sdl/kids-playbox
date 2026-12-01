# Lossless game model packing

Drive, Skate and the shared scenery use one file per model. The logical URL ends in `.glb`. The loader fetches `.glb.pack` in the same folder. It restores the GLB and passes it and the model folder to Three.js. This preserves relative resource URLs. The ordinary static file also works from the offline cache. Treat it as binary data and serve its stored bytes as the response body.

This command packs an authored GLB and verifies its complete contents.

```sh
node scripts/pack-game-model.mjs pack model.glb model.glb.pack
```

This command recovers the original GLB for a 3D editor.

```sh
node scripts/pack-game-model.mjs unpack model.glb.pack restored.glb
```

The packer tests byte shuffling, delta and XOR on geometry buffers before compression. It stores repeated geometry views once and records how to restore each one. The GLB’s JSON, textures and other binary data keep their original bytes. The packer keeps the original unfiltered bytes when they produce a smaller file.

Each pack is an eight-bit RGB PNG. The pixels contain a four-byte little-endian payload length and the model bytes, followed by padding on the last row. The encoder writes one IDAT chunk with filter zero on every row. The fast path inflates that chunk with `DecompressionStream('deflate')`. Browsers without the API decode the same file with their native image decoder and read the opaque RGB channels from an sRGB canvas. Previously generated gzip packs can still be unpacked with the CLI.

`node --test tests/packed-models.test.js` checks the SHA-256 digest of each entire restored GLB against its authored source. When intentionally replacing a model, update its test fingerprint using the new **source** GLB.

While the local server is running, open `/tests/packed-models.browser.html` to check all nine source fingerprints using the browser’s native PNG decoder with `DecompressionStream` disabled.
