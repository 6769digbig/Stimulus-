// Pure training math: no DOM, no network.
export const e1rm = (s) => s.weight * (1 + (s.reps + (s.rir || 0)) / 30);
export const best = (ex) => Math.max(0, ...ex.sets.filter((s) => s.done).map(e1rm));

// Finished entries for one exercise, newest first.
export const historyOf = (workouts, name) =>
  workouts.filter((w) => w.finishedAt)
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .flatMap((w) => w.exercises.filter((e) => e.name.toLowerCase() === name.toLowerCase() && e.sets.some((s) => s.done)));

// Stalled: neither of the last two sessions beat the one before them.
export function isStalled(history) {
  if (history.length < 3) return false;
  const [a, b, c] = history.map(best);
  return c > 0 && Math.max(a, b) <= c;
}
