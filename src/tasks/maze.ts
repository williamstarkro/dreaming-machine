import type { MazeMemory } from '../shared/types';
import { CONFIG } from '../shared/config';

export interface MazeResult {
  wallMap: boolean[][];
  path: [number, number][];
  optimalPath: [number, number][];
  size: number;
}

// Adaptive difficulty state
let adaptiveSizeBonus = 0;
let lastMazePerformance = -1;

export function generateMaze(cycle: number): boolean[][] {
  // Adaptive scaling: if last performance > 0.8, add +4 to size
  if (lastMazePerformance > 0.8) {
    adaptiveSizeBonus += 4;
  } else if (lastMazePerformance >= 0 && lastMazePerformance < 0.3) {
    adaptiveSizeBonus = Math.max(0, adaptiveSizeBonus - 2);
  }

  const size = Math.min(
    CONFIG.tasks.mazeBaseSize + Math.floor(cycle * CONFIG.tasks.mazeSizeGrowth) + adaptiveSizeBonus,
    CONFIG.tasks.maxMazeSize,
  );
  // Ensure odd size for proper maze
  const s = size % 2 === 0 ? size + 1 : size;

  // Initialize grid: true = wall
  const grid: boolean[][] = Array.from({ length: s }, () => Array(s).fill(true));

  // Recursive backtracking
  function carve(x: number, y: number): void {
    grid[y][x] = false;
    const dirs = shuffle([[0, -2], [2, 0], [0, 2], [-2, 0]]);
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx > 0 && nx < s && ny > 0 && ny < s && grid[ny][nx]) {
        grid[y + dy / 2][x + dx / 2] = false;
        carve(nx, ny);
      }
    }
  }

  carve(1, 1);
  return grid;
}

export function bfsSolve(grid: boolean[][], start: [number, number], end: [number, number]): [number, number][] {
  const rows = grid.length;
  const cols = grid[0].length;
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const parent = new Map<string, [number, number] | null>();
  const queue: [number, number][] = [start];
  visited[start[1]][start[0]] = true;
  parent.set(`${start[0]},${start[1]}`, null);

  const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    if (cx === end[0] && cy === end[1]) {
      // Reconstruct path
      const path: [number, number][] = [];
      let current: [number, number] | null = [cx, cy];
      while (current) {
        path.unshift(current);
        current = parent.get(`${current[0]},${current[1]}`) ?? null;
      }
      return path;
    }

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !visited[ny][nx] && !grid[ny][nx]) {
        visited[ny][nx] = true;
        parent.set(`${nx},${ny}`, [cx, cy]);
        queue.push([nx, ny]);
      }
    }
  }

  return []; // No path
}

// ─── Capability Flags ───────────────────────────────────────────────────────
// Strategies are parsed into boolean capabilities. Without a matching strategy,
// the capability is OFF. The agent starts as a blind random walker.

interface AgentCapabilities {
  trackVisited: boolean;   // remember which cells were visited, prefer new ones
  seekGoal: boolean;       // bias movement toward the exit
  backtrack: boolean;      // retreat from dead ends instead of getting stuck
  lookAhead: boolean;      // evaluate corridors before committing
  wallFollow: boolean;     // systematic wall-following exploration
}

function parseCapabilities(strategies: string[]): AgentCapabilities {
  const all = strategies.join(' ').toLowerCase();
  return {
    trackVisited: /unvisited|explored|unexplored|prefer visited|track explored|remember visited/.test(all),
    seekGoal: /toward goal|goal direction|toward exit|manhattan|move closer|seek goal/.test(all),
    backtrack: /backtrack|dead end|dead-end|retreat from|reverse when/.test(all),
    lookAhead: /look ahead|plan before|evaluate corridor|scout ahead/.test(all),
    wallFollow: /wall follow|hug wall|right hand|left hand|systematic wall|follow wall/.test(all),
  };
}

// ─── Partial Observability Solver ───────────────────────────────────────────
// The agent can only see cells within a limited radius. It builds a mental map
// as it explores. Without learned strategies, it walks randomly and gets stuck.

const VIEW_RADIUS = 3; // 7x7 visible window

function revealArea(
  grid: boolean[][],
  cx: number,
  cy: number,
  radius: number,
  known: Map<string, boolean>,
): void {
  const rows = grid.length;
  const cols = grid[0].length;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
        known.set(`${nx},${ny}`, grid[ny][nx]);
      }
    }
  }
}

function countOpenNeighbors(
  x: number,
  y: number,
  known: Map<string, boolean>,
  exclude: Set<string>,
): number {
  const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let count = 0;
  for (const [dx, dy] of dirs) {
    const key = `${x + dx},${y + dy}`;
    if (known.get(key) === false && !exclude.has(key)) count++;
  }
  return count;
}

export function solveMazeAgent(
  grid: boolean[][],
  start: [number, number],
  end: [number, number],
  strategies: string[],
): { path: [number, number][]; deadEnds: number; exploredCells: number } {
  const rows = grid.length;
  const cols = grid[0].length;
  const caps = parseCapabilities(strategies);

  const visited = new Set<string>();
  const known = new Map<string, boolean>();
  const path: [number, number][] = [start];
  let deadEnds = 0;
  let [cx, cy] = start;
  visited.add(`${cx},${cy}`);

  // Reveal initial area
  revealArea(grid, cx, cy, VIEW_RADIUS, known);

  const maxSteps = rows * cols * 3;
  let steps = 0;

  // Wall-following state
  let lastDir: [number, number] = [1, 0]; // start facing right

  while (steps < maxSteps) {
    if (cx === end[0] && cy === end[1]) break;
    steps++;

    // Reveal area around current position
    revealArea(grid, cx, cy, VIEW_RADIUS, known);

    const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    let candidates = dirs
      .map(([dx, dy]) => [cx + dx, cy + dy] as [number, number])
      .filter(([nx, ny]) => {
        const key = `${nx},${ny}`;
        // Can only move to cells the agent knows are open
        return nx >= 0 && nx < cols && ny >= 0 && ny < rows && known.get(key) === false;
      });

    if (candidates.length === 0) {
      // Completely stuck
      if (caps.backtrack && path.length > 1) {
        deadEnds++;
        path.pop();
        [cx, cy] = path[path.length - 1];
        continue;
      }
      // Without backtracking: agent is stuck. Done.
      break;
    }

    // ── Apply capabilities in priority order ──

    // Wall following: systematic exploration (right-hand rule)
    if (caps.wallFollow && candidates.length > 1) {
      // Turn right relative to last direction, try that first
      const rightTurn: Record<string, [number, number]> = {
        '0,-1': [1, 0],   // up → right
        '1,0': [0, 1],    // right → down
        '0,1': [-1, 0],   // down → left
        '-1,0': [0, -1],  // left → up
      };
      const preferred = rightTurn[`${lastDir[0]},${lastDir[1]}`] ?? [1, 0];
      const wallCandidate = candidates.find(([nx, ny]) =>
        nx === cx + preferred[0] && ny === cy + preferred[1]
      );
      if (wallCandidate) {
        candidates = [wallCandidate];
      }
    }

    // Track visited: prefer unvisited cells
    if (caps.trackVisited) {
      const unvisited = candidates.filter(([nx, ny]) => !visited.has(`${nx},${ny}`));
      if (unvisited.length > 0) candidates = unvisited;
    }

    // Seek goal: prefer cells closer to exit
    if (caps.seekGoal && candidates.length > 1) {
      candidates.sort((a, b) => {
        const da = Math.abs(a[0] - end[0]) + Math.abs(a[1] - end[1]);
        const db = Math.abs(b[0] - end[0]) + Math.abs(b[1] - end[1]);
        return da - db;
      });
      // 75% chance to pick best direction (not deterministic — agent is still learning)
      if (Math.random() < 0.75) {
        candidates = [candidates[0]];
      }
    }

    // Look ahead: avoid corridors that lead to dead ends within 3 steps
    if (caps.lookAhead && candidates.length > 1) {
      const scored = candidates.map(([nx, ny]) => {
        const openNeighbors = countOpenNeighbors(nx, ny, known, visited);
        const goalDist = Math.abs(nx - end[0]) + Math.abs(ny - end[1]);
        return { pos: [nx, ny] as [number, number], score: openNeighbors * 10 - goalDist };
      });
      scored.sort((a, b) => b.score - a.score);
      candidates = [scored[0].pos];
    }

    // Pick from remaining candidates
    const next = candidates[Math.floor(Math.random() * candidates.length)];
    lastDir = [next[0] - cx, next[1] - cy] as [number, number];
    visited.add(`${next[0]},${next[1]}`);
    path.push(next);
    [cx, cy] = next;
  }

  return { path, deadEnds, exploredCells: known.size };
}

// ─── Main Entry Point ───────────────────────────────────────────────────────

export async function runMazeTask(cycle: number, strategies: string[]): Promise<{
  performance: number;
  data: MazeMemory;
}> {
  const grid = generateMaze(cycle);
  const size = grid.length;
  const start: [number, number] = [1, 1];
  const end: [number, number] = [size - 2, size - 2];

  const optimalPath = bfsSolve(grid, start, end);

  // Always use the heuristic agent — Claude is the dreaming mind, not the solver
  const caps = parseCapabilities(strategies);
  const capList = Object.entries(caps).filter(([_, v]) => v).map(([k]) => k);
  console.log(`[Maze] ${size}x${size} maze, capabilities: [${capList.join(', ') || 'NONE — pure random walk'}]`);

  const result = solveMazeAgent(grid, start, end, strategies);
  const { path, deadEnds, exploredCells } = result;

  const reachedGoal = path.length > 0 && path[path.length - 1][0] === end[0] && path[path.length - 1][1] === end[1];

  let performance: number;
  if (reachedGoal) {
    // Efficiency: how close to optimal path
    performance = Math.min(optimalPath.length / Math.max(path.length, 1), 1);
  } else {
    // Partial credit: how close did the agent get?
    const lastPos = path[path.length - 1] ?? start;
    const distToGoal = Math.abs(lastPos[0] - end[0]) + Math.abs(lastPos[1] - end[1]);
    const maxDist = Math.abs(start[0] - end[0]) + Math.abs(start[1] - end[1]);
    performance = Math.max(0, (1 - distToGoal / maxDist) * 0.3); // max 30% for not reaching goal
  }

  // Update adaptive difficulty state
  lastMazePerformance = performance;

  console.log(`[Maze] ${reachedGoal ? 'SOLVED' : 'FAILED'} — perf=${(performance * 100).toFixed(0)}%, path=${path.length}, optimal=${optimalPath.length}, deadEnds=${deadEnds}, explored=${exploredCells}`);

  return {
    performance,
    data: {
      type: 'maze',
      size,
      path,
      deadEnds,
      optimalSteps: optimalPath.length,
      actualSteps: path.length,
      wallMap: grid,
    },
  };
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
