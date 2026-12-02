// apps/web/src/shared/lib/image.ts — фото с камеры → компактный JPEG в base64 для отправки на сервер.
// Фото с телефона 3–8 МБ; Claude хватает 1024 px по длинной стороне (~150–300 КБ). Меньше трафика и токенов.

export interface CompressedImage {
  readonly base64: string; // без префикса data:
  readonly mediaType: 'image/jpeg';
  readonly dataUrl: string; // для превью
}

const MAX_SIDE = 1024;
const QUALITY = 0.82;

export async function compressImage(file: File): Promise<CompressedImage> {
  // createImageBitmap учитывает EXIF-поворот (imageOrientation: 'from-image') — фото не ляжет набок
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d недоступен');
    ctx.fillStyle = '#fff'; // PNG с прозрачностью → белый фон, а не чёрный
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', QUALITY);
    return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mediaType: 'image/jpeg', dataUrl };
  } finally {
    bitmap.close();
  }
}
