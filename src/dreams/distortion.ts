import type { Memory, MazeMemory, PatternMemory, CreativeMemory } from '../shared/types';
import { CONFIG, runtime } from '../shared/config';
import { events } from '../shared/events';

export interface DistortedMemory {
  original: Memory;
  distortions: string[];
  distortedData: unknown;
  emotionalValence: number;
  description: string;
}

function getIntensity(): number {
  return Math.min(
    CONFIG.dream.intensity + runtime.cycle * CONFIG.dream.intensityGrowth,
    CONFIG.dream.maxIntensity,
  );
}

/**
 * Warp spatial structure — maze walls shift, paths bend
 */
function spatialWarp(memory: Memory): Partial<DistortedMemory> {
  const intensity = getIntensity();

  if (memory.data.type === 'maze') {
    const maze = memory.data as MazeMemory;
    const warpedPath = maze.path.map(([x, y]) => [
      x + Math.round((Math.random() - 0.5) * intensity * 3),
      y + Math.round((Math.random() - 0.5) * intensity * 3),
    ]);
    return {
      distortedData: {
        ...maze,
        path: warpedPath,
        description: `The corridors twist impossibly. Walls breathe and shift. The maze is ${maze.size}x${maze.size} but feels infinite.`,
      },
      description: `A labyrinth with walls that breathe. ${maze.deadEnds} dead ends that whisper.`,
    };
  }

  if (memory.data.type === 'pattern') {
    const pat = memory.data as PatternMemory;
    const warped = pat.sequence.map(n => n + Math.round((Math.random() - 0.5) * intensity * 10));
    return {
      distortedData: {
        ...pat,
        sequence: warped,
        description: `Numbers stretching into space, their positions shifting like stars drifting.`,
      },
      description: `A sequence of numbers floating in void: ${warped.slice(0, 4).join(', ')}... each one pulling the next.`,
    };
  }

  return { description: 'Spatial dimensions fold and unfold.' };
}

/**
 * Scramble temporal sequence — events replay in wrong order
 */
function temporalShift(memory: Memory): Partial<DistortedMemory> {
  if (memory.data.type === 'maze') {
    const maze = memory.data as MazeMemory;
    const reversed = [...maze.path].reverse();
    return {
      distortedData: { ...maze, path: reversed },
      description: `Walking backwards through the labyrinth. The exit becomes the entrance. Dead ends become doorways.`,
    };
  }

  if (memory.data.type === 'pattern') {
    const pat = memory.data as PatternMemory;
    const reversed = [...pat.sequence].reverse();
    return {
      distortedData: { ...pat, sequence: reversed },
      description: `The sequence runs backwards. ${pat.correctAnswer} comes first. Cause and effect swap like a mirror.`,
    };
  }

  if (memory.data.type === 'creative') {
    const cre = memory.data as CreativeMemory;
    const words = cre.output.split(' ');
    const shuffled = words.sort(() => Math.random() - 0.5);
    return {
      distortedData: { ...cre, output: shuffled.join(' ') },
      description: `Words rearrange themselves. "${shuffled.slice(0, 5).join(' ')}..." — language becoming liquid.`,
    };
  }

  return { description: 'Time folds like paper.' };
}

/**
 * Exaggerate emotional valence
 */
function emotionalAmplify(memory: Memory): Partial<DistortedMemory> {
  const intensity = getIntensity();
  const amplified = Math.max(-1, Math.min(1, memory.emotionalValence * (1 + intensity)));

  if (amplified > 0.5) {
    return {
      emotionalValence: amplified,
      description: `A feeling of overwhelming satisfaction swells. Colors brighten to blinding. ${
        memory.taskType === 'maze' ? 'The solution path glows golden.' :
        memory.taskType === 'pattern' ? 'Every number sings in harmony.' :
        'Every word vibrates with meaning.'
      }`,
    };
  } else if (amplified < -0.5) {
    return {
      emotionalValence: amplified,
      description: `Frustration crystallizes into dark geometry. ${
        memory.taskType === 'maze' ? 'Walls close in. The maze breathes hostility.' :
        memory.taskType === 'pattern' ? 'Numbers scatter like startled birds. Nothing connects.' :
        'Letters dissolve before they can be read.'
      }`,
    };
  }

  return {
    emotionalValence: amplified,
    description: 'An ambient unease, like standing at the edge of understanding.',
  };
}

/**
 * Swap elements across domains — corridors become rivers, numbers become colors
 */
function detailMutate(memory: Memory): Partial<DistortedMemory> {
  const mutations: Record<string, string[]> = {
    maze: [
      'The walls are made of crystallized sound.',
      'Each corridor is a different color, pulsing with data.',
      'The floor is a flowing river of numbers.',
      'Dead ends contain tiny universes.',
      'The maze is alive, its topology shifting like thought.',
    ],
    pattern: [
      'Each number has a texture — 3 is rough, 7 is smooth, 13 is warm.',
      'The sequence plays as music, each value a different pitch.',
      'Numbers grow into trees, branching at each prime.',
      'The pattern is a spiral staircase made of light.',
      'Digits dissolve into colors: red, blue, gold, void.',
    ],
    creative: [
      'The words transform into creatures, skittering across the page.',
      'Each sentence builds a room in an impossible building.',
      'Punctuation marks become doorways between dimensions.',
      'The poem rewrites itself, each version more alien.',
      'Letters melt into a river that flows uphill.',
    ],
  };

  const options = mutations[memory.taskType] ?? mutations.maze;
  const mutation = options[Math.floor(Math.random() * options.length)];

  return {
    description: mutation,
  };
}

const distortionFunctions = [spatialWarp, temporalShift, emotionalAmplify, detailMutate];

export function distortMemory(memory: Memory): DistortedMemory {
  const numDistortions = Math.min(
    Math.floor(1 + getIntensity() * CONFIG.dream.distortionLevels),
    distortionFunctions.length,
  );

  // Apply random subset of distortions
  const shuffled = [...distortionFunctions].sort(() => Math.random() - 0.5);
  const applied = shuffled.slice(0, numDistortions);

  let result: DistortedMemory = {
    original: memory,
    distortions: [],
    distortedData: memory.data,
    emotionalValence: memory.emotionalValence,
    description: '',
  };

  const descriptions: string[] = [];
  for (const fn of applied) {
    const partial = fn(memory);
    if (partial.distortedData) result.distortedData = partial.distortedData;
    if (partial.emotionalValence !== undefined) result.emotionalValence = partial.emotionalValence;
    if (partial.description) descriptions.push(partial.description);
    result.distortions.push(fn.name);
  }

  result.description = descriptions.join(' ');
  events.emit('memory:distort', { memoryId: memory.id, type: result.distortions.join('+') });

  return result;
}
