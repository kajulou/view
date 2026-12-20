// Foto verkleinern: längste Seite ≤ max px, JPEG 0.8.
export function fitSize(w, h, max = 1000) {
  const f = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
}

export async function resizePhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); // wirft, wenn nicht dekodierbar
  const { w, h } = fitSize(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
  if (!blob) throw new Error('Bild konnte nicht gespeichert werden');
  return blob;
}
