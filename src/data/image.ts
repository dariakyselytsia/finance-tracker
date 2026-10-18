/** A photo ready to send to the model. */
export interface PreparedImage {
  base64: string;
  mimeType: 'image/jpeg';
  /** For showing the photo while it is read; revoke when done. */
  previewUrl: string;
}

/**
 * Shrinks a receipt photo to at most `maxSide` px on its long side and
 * re-encodes it as JPEG: phone photos are several MB, and text on a receipt
 * stays readable at this size. EXIF rotation is applied.
 */
export async function prepareImage(file: Blob, maxSide = 1600, quality = 0.85): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступний');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Не вдалося стиснути фото'))), 'image/jpeg', quality),
  );
  return { base64: await toBase64(blob), mimeType: 'image/jpeg', previewUrl: URL.createObjectURL(blob) };
}

/** A file's bytes as base64, for sending it to the model inline. */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      resolve(dataUrl.slice(dataUrl.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Не вдалося прочитати файл'));
    reader.readAsDataURL(blob);
  });
}
