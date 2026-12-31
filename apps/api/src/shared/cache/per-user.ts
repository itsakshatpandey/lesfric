/** Loaded again after this long, for what changes without a request: jobs, scripts, other servers. */
const MAX_AGE = 5 * 60_000;

/** Keeps what was last loaded for each user until they change something. */
export function perUser<T>() {
  const kept = new Map<string, { at: number; value: Promise<T> }>();
  return {
    /** `variant` tells apart what differs for the same user, such as the timezone. */
    get(userId: string, variant: string, load: () => Promise<T>): Promise<T> {
      const key = `${userId}\n${variant}`;
      const found = kept.get(key);
      if (found && Date.now() - found.at < MAX_AGE) return found.value;
      const made = { at: Date.now(), value: load() };
      kept.set(key, made);
      made.value.catch(() => {
        if (kept.get(key) === made) kept.delete(key);
      });
      return made.value;
    },
    forget(userId: string): void {
      for (const key of kept.keys()) if (key.startsWith(`${userId}\n`)) kept.delete(key);
    },
  };
}
