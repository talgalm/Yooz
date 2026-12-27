import { generateImage } from '../aiAgent/gemini';
import { storeAiImage } from '../aiAgent/imageStore';
import { isMediaConfigured } from '../mediaStore';
import { portraitPrompt } from './prompts';
import type { LessonCharacter } from './types';

const PORTRAIT = { aspectRatio: '3:4', attempts: 2 };

export interface Portrait {
  url: string;
  costUsd: number;
}

export async function drawPortrait(character: LessonCharacter, draw = generateImage, store = storeAiImage): Promise<Portrait> {
  if (!isMediaConfigured()) return { url: '', costUsd: 0 };
  let costUsd = 0;
  try {
    const image = await draw(portraitPrompt(character), PORTRAIT);
    costUsd = image.costUsd;
    return { url: await store(image, 'character'), costUsd };
  } catch (err) {
    console.error('[characterLesson] the character image failed', err);
    return { url: '', costUsd };
  }
}
