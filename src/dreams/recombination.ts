import type { Memory, DreamFragment, VisualElement } from '../shared/types';
import type { DistortedMemory } from './distortion';

/**
 * Blend two distorted memories into a dream fragment
 */
export function recombine(a: DistortedMemory, b: DistortedMemory): DreamFragment {
  // Calculate novelty based on how different the source memories are
  const taskMatch = a.original.taskType === b.original.taskType ? 0 : 1;
  const valenceDiff = Math.abs(a.emotionalValence - b.emotionalValence);
  const noveltyScore = taskMatch * 0.5 + valenceDiff * 0.3 + Math.random() * 0.2;

  // Blend emotional valence
  const blendedValence = (a.emotionalValence + b.emotionalValence) / 2 +
    (Math.random() - 0.5) * 0.3;

  // Generate visual elements from the blend
  const visualElements = generateVisualElements(a, b, blendedValence);

  // Create blended description
  const description = blendDescriptions(a, b);

  return {
    sourceMemories: [a.original.id, b.original.id],
    distortedContent: {
      blend: [a.distortedData, b.distortedData],
      description,
      sourceTasks: [a.original.taskType, b.original.taskType],
    },
    emotionalValence: Math.max(-1, Math.min(1, blendedValence)),
    noveltyScore,
    visualElements,
  };
}

function generateVisualElements(
  a: DistortedMemory,
  b: DistortedMemory,
  valence: number,
): VisualElement[] {
  const elements: VisualElement[] = [];

  // Color from emotional valence
  if (valence > 0.3) {
    elements.push({
      type: 'color',
      description: 'warm golden light spreading from center',
      intensity: Math.abs(valence),
    });
  } else if (valence < -0.3) {
    elements.push({
      type: 'color',
      description: 'deep crimson shadows pulsing at edges',
      intensity: Math.abs(valence),
    });
  } else {
    elements.push({
      type: 'color',
      description: 'shifting iridescent purple-blue haze',
      intensity: 0.5,
    });
  }

  // Shape from task types
  const taskShapes: Record<string, VisualElement> = {
    maze: {
      type: 'shape',
      description: 'labyrinthine corridors made of light particles',
      intensity: 0.8,
    },
    pattern: {
      type: 'shape',
      description: 'geometric orbits, spiraling number constellations',
      intensity: 0.7,
    },
    creative: {
      type: 'shape',
      description: 'flowing text ribbons dissolving into mist',
      intensity: 0.6,
    },
  };

  if (taskShapes[a.original.taskType]) {
    elements.push(taskShapes[a.original.taskType]);
  }
  if (taskShapes[b.original.taskType] && a.original.taskType !== b.original.taskType) {
    elements.push(taskShapes[b.original.taskType]);
  }

  // Movement based on performance
  const avgPerf = (a.original.performance + b.original.performance) / 2;
  elements.push({
    type: 'movement',
    description: avgPerf > 0.7
      ? 'particles converging into crystal structures, orderly yet alive'
      : avgPerf < 0.3
      ? 'chaotic dispersion, fragments scattering and regrouping'
      : 'slow orbital drift, particles seeking but not finding patterns',
    intensity: 1 - avgPerf,
  });

  return elements;
}

function blendDescriptions(a: DistortedMemory, b: DistortedMemory): string {
  const connectors = [
    'dissolves into',
    'merges with',
    'becomes',
    'transforms through',
    'echoes within',
    'fractures into',
  ];
  const connector = connectors[Math.floor(Math.random() * connectors.length)];

  // Take key phrases from each
  const aPhrase = a.description.split('.')[0] || 'a shifting memory';
  const bPhrase = b.description.split('.')[0] || 'another shifting memory';

  return `${aPhrase} ${connector} ${bPhrase}.`;
}

/**
 * Create a solo dream fragment from a single distorted memory
 */
export function soloFragment(d: DistortedMemory): DreamFragment {
  return {
    sourceMemories: [d.original.id],
    distortedContent: {
      data: d.distortedData,
      description: d.description,
      sourceTask: d.original.taskType,
    },
    emotionalValence: d.emotionalValence,
    noveltyScore: 0.3 + Math.random() * 0.3,
    visualElements: [{
      type: 'shape',
      description: d.description.slice(0, 80),
      intensity: Math.abs(d.emotionalValence),
    }],
  };
}
