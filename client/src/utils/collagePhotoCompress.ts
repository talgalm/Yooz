const MAX_EDGE = 1080;
const JPEG_QUALITY = 0.85;
const SHOT_MAX_EDGE = 1440;
const SHOT_QUALITY = 0.92;
const SHRINK_TIMEOUT_MS = 8_000;

function jpegOf(source: CanvasImageSource, width: number, height: number, maxEdge: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (out) => (out ? resolve(out) : reject(new Error('compress failed'))),
      'image/jpeg',
      quality,
    );
  });
}

async function shrink(blob: Blob, maxEdge: number, quality: number): Promise<Blob> {
  if (!blob.type.startsWith('image/')) return blob;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return blob;
  }
  try {
    return await jpegOf(bitmap, bitmap.width, bitmap.height, maxEdge, quality) ?? blob;
  } finally {
    bitmap.close();
  }
}

export function compressPhotoForCollage(blob: Blob): Promise<Blob> {
  return shrink(blob, MAX_EDGE, JPEG_QUALITY);
}

export async function photoFromVideo(video: HTMLVideoElement): Promise<Blob> {
  const photo = await jpegOf(video, video.videoWidth, video.videoHeight, SHOT_MAX_EDGE, SHOT_QUALITY);
  if (!photo) throw new Error('no photo');
  return photo;
}

export function lighterPhoto(blob: Blob): Promise<Blob> {
  const giveUp = new Promise<Blob>((resolve) => { setTimeout(() => resolve(blob), SHRINK_TIMEOUT_MS); });
  return Promise.race([shrink(blob, SHOT_MAX_EDGE, SHOT_QUALITY).catch(() => blob), giveUp]);
}
