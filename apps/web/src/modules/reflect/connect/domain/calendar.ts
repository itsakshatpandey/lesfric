interface Placed {
  start: number;
  end: number;
}

/**
 * Puts blocks that share time side by side: each gets a column and the number of
 * columns its group needs.
 */
export function inColumns<T extends Placed>(blocks: T[]): (T & { col: number; cols: number })[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: (T & { col: number; cols: number })[] = [];
  let group: (T & { col: number; cols: number })[] = [];
  let ends: number[] = [];
  let groupEnd = -Infinity;
  const close = () => {
    for (const b of group) b.cols = ends.length;
    out.push(...group);
    group = [];
    ends = [];
  };
  for (const block of sorted) {
    if (block.start >= groupEnd) close();
    let col = ends.findIndex((end) => end <= block.start);
    if (col === -1) col = ends.push(block.end) - 1;
    else ends[col] = block.end;
    group.push({ ...block, col, cols: 1 });
    groupEnd = Math.max(groupEnd, block.end);
  }
  close();
  return out;
}
