/** "45m", "2h 05m" */
export const length = (ms: number) => {
  const minutes = Math.round(ms / 60_000);
  return minutes < 60
    ? `${String(minutes)}m`
    : `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, '0')}m`;
};
