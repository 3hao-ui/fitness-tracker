export interface CompressedMealPhoto {
  aiImageDataUrl: string; // <= 1024px JPEG 0.75 for multimodal vision API
  thumbDataUrl: string; // <= 256px JPEG 0.65 for local diary thumbnail
  mimeType: 'image/jpeg';
  base64Payload: string; // Raw base64 without data:image/jpeg;base64, prefix
}

function resizeImageElement(
  img: HTMLImageElement,
  maxEdge: number,
  quality: number
): string {
  const longestEdge = Math.max(img.width, img.height);
  const scale = longestEdge > 0 ? Math.min(1, maxEdge / longestEdge) : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器不支持图片压缩 Canvas');
  }
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressDataUrl(
  dataUrl: string
): Promise<CompressedMealPhoto> {
  const normalizedUrl = dataUrl.startsWith('data:')
    ? dataUrl
    : `data:image/jpeg;base64,${dataUrl}`;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('解析图片格式失败'));
    el.src = normalizedUrl;
  });

  const aiImageDataUrl = resizeImageElement(img, 1024, 0.75);
  const thumbDataUrl = resizeImageElement(img, 256, 0.65);
  const base64Payload = aiImageDataUrl.split(',')[1] ?? '';

  return {
    aiImageDataUrl,
    thumbDataUrl,
    mimeType: 'image/jpeg',
    base64Payload
  };
}

export async function compressImageFile(
  file: File | Blob
): Promise<CompressedMealPhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  return compressDataUrl(dataUrl);
}

export async function compressPhysiquePhotoFile(file: File | Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取形体照片失败'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('解析形体照片格式失败'));
    el.src = dataUrl;
  });

  return resizeImageElement(img, 720, 0.72);
}

export function wrapStoredDataUrlAsPhoto(dataUrl: string): CompressedMealPhoto {
  const normalizedUrl = dataUrl.startsWith('data:')
    ? dataUrl
    : `data:image/jpeg;base64,${dataUrl}`;
  const base64Payload = normalizedUrl.split(',')[1] ?? '';
  return {
    aiImageDataUrl: normalizedUrl,
    thumbDataUrl: normalizedUrl,
    mimeType: 'image/jpeg',
    base64Payload
  };
}
