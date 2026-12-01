export function panorama(url) {
  const image = new Image();
  image.src = url;
  return image;
}

export function paintPanorama(ctx, image, width, height, cameraX) {
  if (!image.complete || !image.naturalWidth) return false;
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawnWidth = image.naturalWidth * scale;
  const margin = Math.max(0, drawnWidth - width);
  const offset = Math.min(margin, margin * 0.32 + cameraX * 0.16);
  ctx.drawImage(
    image,
    -offset,
    (height - image.naturalHeight * scale) / 2,
    drawnWidth,
    image.naturalHeight * scale,
  );
  return true;
}
