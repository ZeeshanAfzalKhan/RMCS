/**
 * Run `fn` and return `{ result, ms }`, where `ms` is the CPU time it used.
 * Bot speed tests use CPU time, not wall-clock time: `npm test` runs every test
 * file in parallel, and on a loaded machine wall-clock time jumps for reasons
 * that have nothing to do with the bot.
 */
export function cpuTimed(fn) {
  const t0 = process.cpuUsage();
  const result = fn();
  const used = process.cpuUsage(t0);
  return { result, ms: (used.user + used.system) / 1000 };
}
