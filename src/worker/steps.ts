// Runs every step even when an earlier one fails, then fails the run so it still shows up as an error.
export const runSteps = async (steps: [name: string, fn: () => Promise<unknown>][]) => {
  const failed: string[] = [];
  for (const [name, fn] of steps) {
    try {
      await fn();
    } catch (e) {
      failed.push(name);
      console.error(`cron ${name} failed`, e instanceof Error ? e.message : e);
    }
  }
  if (failed.length) throw new Error(`cron steps failed: ${failed.join(", ")}`);
};
