import { newMediaKey } from '../../utils/mediaKeys';
import { putMedia } from '../mediaStore';
import type { GeneratedImage } from './gemini';

function extensionOf(mimeType: string): string {
  if (mimeType.includes('jpeg')) return 'jpg';
  return mimeType.includes('webp') ? 'webp' : 'png';
}

export async function storeAiImage(image: GeneratedImage, name: string): Promise<string> {
  const extension = extensionOf(image.mimeType);
  const stored = await putMedia(newMediaKey('yooz/ai-images', `${name}.${extension}`, extension), image.bytes, image.mimeType);
  return stored.url;
}
