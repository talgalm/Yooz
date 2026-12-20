// A configure message can update a preview without restarting the current round.
export function applyDesign(vars) {
  const root = document.documentElement;
  root.classList.toggle('general-theme', vars != null);
  for (const key of Array.from(root.style)) {
    if (key.startsWith('--game-')) root.style.removeProperty(key);
  }
  for (const [key, value] of Object.entries(vars ?? {})) {
    if (key.startsWith('--game-')) root.style.setProperty(key, value);
  }
}
