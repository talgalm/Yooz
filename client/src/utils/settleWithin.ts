export function settleWithin(work: Promise<unknown>, patienceMs: number): Promise<void> {
  return new Promise((resolve) => {
    const id = setTimeout(resolve, patienceMs);
    const settled = () => {
      clearTimeout(id);
      resolve();
    };
    work.then(settled, settled);
  });
}
