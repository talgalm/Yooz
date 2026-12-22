export function limitedRunner(atOnce: number): (job: () => Promise<unknown>) => void {
  let active = 0;
  const waiting: (() => Promise<unknown>)[] = [];
  const run = (job: () => Promise<unknown>): void => {
    if (active >= atOnce) {
      waiting.push(job);
      return;
    }
    active += 1;
    void job()
      .catch(() => undefined)
      .finally(() => {
        active -= 1;
        const next = waiting.shift();
        if (next) run(next);
      });
  };
  return run;
}
