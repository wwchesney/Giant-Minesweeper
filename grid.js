// grid.js — infinite grid logic: deterministic mine placement + sparse reveal/flag state
const Grid = (() => {
  const DENSITY = 0.155; // ~15.5%, intermediate-ish classic Minesweeper density
  const MAP_MIN = -100000;
  const MAP_MAX = 100000;
  // Hard cap on cells revealed by a single flood-fill. At low DENSITY, "0" cells
  // (all 8 neighbors safe) become common enough that a fill can otherwise try to
  // spread across nearly the whole MAP_MIN..MAP_MAX space in one click.
  const MAX_FLOOD_FILL = 20000;

  // Region-clear win condition: 60x40 area centered on the start point (0,0)
  const REGION = {
    minX: -30, maxX: 29, // 60 wide
    minY: -20, maxY: 19, // 40 tall
  };

  let seed = 0;
  let firstClick = null; // {x,y} — set on first reveal, guarantees a safe opening
  let cellState = new Map(); // "x,y" -> { revealed: bool, flagged: bool }
  let minesInRegionCache = null;

  function key(x, y) {
    return x + ',' + y;
  }

  // Deterministic hash of (seed, x, y) -> float in [0,1). Same seed+coords always
  // produce the same result, so mine locations never need to be stored or pre-generated.
  function hash2(x, y, s) {
    let h = (s ^ 0x9e3779b9) >>> 0;
    h = Math.imul(h ^ x, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h ^ y, 0xc2b2ae35);
    h ^= h >>> 16;
    h = Math.imul(h ^ (h >>> 15), 0x2545f491);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }

  function isMine(x, y) {
    // Classic first-click safety: the clicked cell and its 8 neighbors are never mines.
    if (firstClick && Math.abs(x - firstClick.x) <= 1 && Math.abs(y - firstClick.y) <= 1) {
      return false;
    }
    return hash2(x | 0, y | 0, seed) < DENSITY;
  }

  function neighborMineCount(x, y) {
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (isMine(x + dx, y + dy)) count++;
      }
    }
    return count;
  }

  function getState(x, y) {
    return cellState.get(key(x, y)) || { revealed: false, flagged: false };
  }

  function setSeed(s) {
    seed = s >>> 0;
    firstClick = null;
    cellState = new Map();
    minesInRegionCache = null;
  }

  function getSeed() {
    return seed;
  }

  function inRegion(x, y) {
    return x >= REGION.minX && x <= REGION.maxX && y >= REGION.minY && y <= REGION.maxY;
  }

  function minesInRegion() {
    if (minesInRegionCache !== null) return minesInRegionCache;
    let count = 0;
    for (let y = REGION.minY; y <= REGION.maxY; y++) {
      for (let x = REGION.minX; x <= REGION.maxX; x++) {
        if (isMine(x, y)) count++;
      }
    }
    minesInRegionCache = count;
    return count;
  }

  // Reveal a cell. Handles flood-fill for zero-adjacent-mine cells iteratively
  // (avoids recursion depth issues on large open areas).
  function reveal(x, y) {
    if (x < MAP_MIN || x > MAP_MAX || y < MAP_MIN || y > MAP_MAX) return { mine: false };
    const st = getState(x, y);
    if (st.revealed || st.flagged) return { mine: false };

    if (!firstClick) {
      firstClick = { x, y };
      minesInRegionCache = null; // first-click safety may change mine counts near here
    }

    if (isMine(x, y)) {
      cellState.set(key(x, y), { revealed: true, flagged: false });
      return { mine: true };
    }

    // Breadth-first (queue with a head cursor, not stack.pop()) so that when
    // MAX_FLOOD_FILL cuts a fill short, the budget is spent on cells near the
    // click first — a depth-first stack can wander far away in one direction
    // before ever coming back for close-by cells.
    const queue = [[x, y]];
    let head = 0;
    const seen = new Set();
    let revealedCount = 0;
    while (head < queue.length && revealedCount < MAX_FLOOD_FILL) {
      const [cx, cy] = queue[head++];
      const k = key(cx, cy);
      if (seen.has(k)) continue;
      seen.add(k);

      const cst = getState(cx, cy);
      if (cst.revealed || cst.flagged || isMine(cx, cy)) continue;

      cellState.set(k, { revealed: true, flagged: false });
      revealedCount++;

      if (neighborMineCount(cx, cy) === 0) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx, ny = cy + dy;
            if (nx < MAP_MIN || nx > MAP_MAX || ny < MAP_MIN || ny > MAP_MAX) continue;
            queue.push([nx, ny]);
          }
        }
      }
    }
    return { mine: false };
  }

  function toggleFlag(x, y) {
    const k = key(x, y);
    const st = cellState.get(k) || { revealed: false, flagged: false };
    if (st.revealed) return st.flagged;
    st.flagged = !st.flagged;
    cellState.set(k, st);
    return st.flagged;
  }

  function flaggedCount() {
    let c = 0;
    for (const v of cellState.values()) if (v.flagged) c++;
    return c;
  }

  // Region-clear win: every non-mine cell within REGION has been revealed.
  function isRegionCleared() {
    for (let y = REGION.minY; y <= REGION.maxY; y++) {
      for (let x = REGION.minX; x <= REGION.maxX; x++) {
        if (!isMine(x, y) && !getState(x, y).revealed) return false;
      }
    }
    return true;
  }

  // Chording: clicking an already-revealed numbered cell whose adjacent flag
  // count matches its number reveals all remaining (unflagged) neighbors.
  // A wrongly-flagged neighbor can still be a mine — same risk as classic Minesweeper.
  function chord(x, y) {
    if (!getState(x, y).revealed || isMine(x, y)) {
      return { triggered: false, mine: false, hitCell: null };
    }
    const count = neighborMineCount(x, y);
    if (count === 0) return { triggered: false, mine: false, hitCell: null };

    const neighbors = [];
    let flagged = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx, ny = y + dy;
        neighbors.push([nx, ny]);
        if (getState(nx, ny).flagged) flagged++;
      }
    }
    if (flagged !== count) return { triggered: false, mine: false, hitCell: null };

    let hitCell = null;
    for (const [nx, ny] of neighbors) {
      const nst = getState(nx, ny);
      if (nst.revealed || nst.flagged) continue;
      const result = reveal(nx, ny);
      if (result.mine && !hitCell) hitCell = { x: nx, y: ny };
    }
    return { triggered: true, mine: !!hitCell, hitCell };
  }

  return {
    DENSITY, MAP_MIN, MAP_MAX, REGION,
    setSeed, getSeed,
    isMine, neighborMineCount, getState,
    inRegion, minesInRegion,
    reveal, toggleFlag, flaggedCount, chord,
    isRegionCleared,
  };
})();

if (typeof module !== 'undefined') module.exports = Grid;
