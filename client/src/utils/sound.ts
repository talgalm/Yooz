export interface Sound {
  play: (rate?: number) => void;
  stop: () => void;
  close: () => void;
}

type AudioContextClass = typeof AudioContext;

let sharedAudio: AudioContext | null = null;

const WAKE_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];

function wakeOnGesture(context: AudioContext) {
  const wake = () => {
    if (context.state === 'running' || context.state === 'closed') {
      WAKE_EVENTS.forEach((name) => window.removeEventListener(name, wake, true));
      return;
    }
    context.resume().catch(() => undefined);
  };
  WAKE_EVENTS.forEach((name) => window.addEventListener(name, wake, true));
}

function audioContext(): AudioContext | null {
  if (sharedAudio && sharedAudio.state !== 'closed') return sharedAudio;
  const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
  if (!Context) return null;
  try {
    sharedAudio = new Context();
  } catch {
    return null;
  }
  wakeOnGesture(sharedAudio);
  return sharedAudio;
}

export function createSound(src: string): Sound {
  const context = audioContext();
  if (!context) return { play: () => undefined, stop: () => undefined, close: () => undefined };
  context.resume().catch(() => undefined);
  let buffer: AudioBuffer | null = null;
  let closed = false;
  const playing = new Set<AudioBufferSourceNode>();
  fetch(src)
    .then((response) => response.arrayBuffer())
    .then((data) => context.decodeAudioData(data))
    .then((decoded) => {
      if (!closed) buffer = decoded;
    })
    .catch(() => undefined);
  return {
    play(rate = 1) {
      if (!buffer || closed) return;
      if (context.state !== 'running') context.resume().catch(() => undefined);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(context.destination);
      source.onended = () => playing.delete(source);
      playing.add(source);
      source.start();
    },
    stop() {
      playing.forEach((source) => {
        try {
          source.stop();
        } catch {
          return;
        }
      });
      playing.clear();
    },
    close() {
      closed = true;
      buffer = null;
    },
  };
}
