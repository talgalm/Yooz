import { createSound, type Sound } from './sound';

const CIPHER_REVEAL_SOUND = '/sounds/cipher-reveal.wav';

let revealSound: Sound | null = null;

function unlockOnFirstTap() {
  if (!revealSound) revealSound = createSound(CIPHER_REVEAL_SOUND);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlockOnFirstTap, { once: true, capture: true });
}

export function playCipherRevealSound(): void {
  if (!revealSound) revealSound = createSound(CIPHER_REVEAL_SOUND);
  revealSound.stop();
  revealSound.play();
}

export function stopCipherRevealSound(): void {
  revealSound?.stop();
}
