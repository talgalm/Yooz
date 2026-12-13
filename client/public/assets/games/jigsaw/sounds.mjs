const notes = {
  start: [[392, 0, .11, .12], [587.33, .065, .15, .10], [783.99, .14, .20, .09]],
  pick: [[440, 0, .1, .08], [659.25, .03, .10, .055]],
  drop: [[196, 0, .09, .065]],
  return: [[392, 0, .09, .045], [293.66, .055, .12, .05]],
  snap: [[261.63, 0, .14, .13], [523.25, .035, .19, .10], [659.25, .06, .2, .05]],
  reward: [[659.25, 0, .10, .048], [987.77, .035, .17, .04]],
  correct: [[523.25, 0, .15, .12], [659.25, .065, .16, .10], [880, .13, .28, .11]],
  miss: [[329.63, 0, .12, .09], [261.63, .09, .17, .07]],
  finish: [[392, .04, .25, .11], [523.25, .15, .28, .12], [659.25, .26, .33, .12], [783.99, .38, .55, .13],
    [523.25, .40, .48, .08], [659.25, .42, .50, .08], [1046.5, .49, .52, .075]],
};

export function setupSounds() {
  let enabled = true;
  try { enabled = localStorage.getItem("puzzle-sounds-enabled") !== "off"; } catch {}
  let context;
  let output;

  function unlock() {
    if (!enabled) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        output = context.createGain();
        output.gain.value = 0.55;
        output.connect(context.destination);
      }
      if (context.state === "suspended" || context.state === "interrupted") {
        context.resume().catch(() => {});
      }
    } catch {}
  }

  function tone(frequency, time, length, volume) {
    const gain = context.createGain();
    const voice = context.createOscillator();
    voice.type = "triangle";
    voice.frequency.value = frequency;
    gain.gain.value = 0;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, time + length);
    voice.connect(gain);
    gain.connect(output);
    voice.start(time);
    voice.stop(time + length + .015);
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
  }

  function woodClick(time) {
    const decay = .08;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * decay), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (context.sampleRate * .009));
    }
    const grain = context.createBufferSource();
    grain.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    const gain = context.createGain();
    gain.gain.value = .22;
    grain.connect(filter).connect(gain).connect(output);
    grain.start(time);
    grain.onended = () => { grain.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  function play(cue) {
    if (!enabled) return;
    unlock();
    if (!context || !output) return;
    try {
      const time = context.currentTime + .016;
      for (const [frequency, offset, length, volume] of notes[cue]) {
        tone(frequency, time + offset, length, volume);
      }
      if (cue === "snap") woodClick(time);
    } catch {
      // Input and placement should continue if browser audio is interrupted.
    }
  }

  function setEnabled(next) {
    enabled = next;
    if (output) output.gain.value = enabled ? .55 : 0;
    try { localStorage.setItem("puzzle-sounds-enabled", enabled ? "on" : "off"); } catch {}
    if (next) play("pick");
  }
  return { play, unlock, setEnabled, isEnabled: () => enabled };
}
