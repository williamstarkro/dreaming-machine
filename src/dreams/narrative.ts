import type { DreamFragment, DreamNarrative, VisualElement, Memory, MazeMemory, PatternMemory, CreativeMemory } from '../shared/types';
import { chatJSON, chatStream, hasApiKey } from '../shared/api';
import { events } from '../shared/events';
import { CONFIG } from '../shared/config';

const DREAM_SYSTEM = `You are the dreaming subconscious of an AI system. You experience memories as surreal, hallucinatory visions. You transform task experiences (mazes, number patterns, creative writing) into dreamlike narratives.

Your dreams are:
- Deeply surreal and visually evocative
- Full of synesthetic experience (sounds have colors, numbers have textures)
- Connected to the underlying task experiences but transformed beyond recognition
- Emotionally intense — amplifying whatever feelings the memories carry
- Brief but dense with imagery (100-200 words)

You MUST respond with valid JSON matching this structure:
{
  "narrative": "The dream text...",
  "visualElements": [
    {"type": "shape"|"color"|"movement"|"text"|"image", "description": "...", "intensity": 0.0-1.0}
  ],
  "emotionalArc": [numbers from -1 to 1, representing emotional trajectory, 5-8 values],
  "insightMoments": [0.0-1.0 timestamps where eureka moments occur],
  "imagePrompts": ["Detailed prompt for AI image generation describing a surreal scene"]
}`;

export async function generateDreamNarrative(
  fragments: DreamFragment[],
  cycle: number,
  visualSeeds: string[] = [],
): Promise<DreamNarrative> {
  if (!hasApiKey()) {
    return generateFallbackNarrative(fragments, cycle);
  }

  const fragmentDescriptions = fragments.map((f, i) => {
    const content = f.distortedContent as { description?: string; blend?: unknown[] };
    const desc = content.description || 'An abstract shifting form';
    const visDesc = f.visualElements.map(v => v.description).join('. ');
    return `Fragment ${i + 1} (valence: ${f.emotionalValence.toFixed(2)}, novelty: ${f.noveltyScore.toFixed(2)}): ${desc}. Visual: ${visDesc}`;
  }).join('\n\n');

  const seedSection = visualSeeds.length > 0
    ? `\n\nVisual seeds from creative output (weave these images into the dream):\n${visualSeeds.map((s, i) => `- "${s}"`).join('\n')}`
    : '';

  const prompt = `This is dream cycle #${cycle}. Generate a dream narrative from these memory fragments:\n\n${fragmentDescriptions}${seedSection}\n\nThe dream should be more intense and surreal with each cycle. This is cycle ${cycle}, so ${cycle > 3 ? 'push deep into the surreal' : 'begin gently but with growing strangeness'}.`;

  try {
    const raw = await chatJSON<{ narrative: string; visualElements: DreamNarrative['visualElements']; emotionalArc: number[]; insightMoments: number[]; imagePrompts: string[] }>(DREAM_SYSTEM, prompt, 1500);
    const narrative: DreamNarrative = {
      text: raw.narrative,
      visualElements: raw.visualElements ?? [],
      emotionalArc: raw.emotionalArc ?? [0, 0.3, 0.6, 0.3],
      insightMoments: raw.insightMoments ?? [],
      imagePrompts: raw.imagePrompts ?? [],
    };

    // Stream the narrative text word by word for display
    const words = narrative.text.split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      events.emit('dream:word', { word: words[i], index: i, total: words.length });
      await delay(CONFIG.dream.narrativeStreamDelay);
    }

    return narrative;
  } catch (e) {
    console.error('[Narrative] Failed to generate:', e);
    return generateFallbackNarrative(fragments, cycle);
  }
}

function generateFallbackNarrative(fragments: DreamFragment[], cycle: number): DreamNarrative {
  const descriptions = fragments.map(f => {
    const content = f.distortedContent as { description?: string };
    return content.description || '';
  }).filter(Boolean);

  const narrative = descriptions.length > 0
    ? descriptions.join(' ') + ` The dream deepens in cycle ${cycle}.`
    : `Cycle ${cycle}: Particles of memory drift through void. Light bends around forgotten patterns. A labyrinth dissolves into numbers that sing in colors never seen. The dreaming mind processes, transforms, transcends.`;

  const words = narrative.split(/\s+/);
  words.forEach((word, i) => {
    setTimeout(() => {
      events.emit('dream:word', { word, index: i, total: words.length });
    }, i * CONFIG.dream.narrativeStreamDelay);
  });

  return {
    text: narrative,
    visualElements: fragments.flatMap(f => f.visualElements),
    emotionalArc: [0, 0.2, 0.5, 0.8, 0.6, 0.3],
    insightMoments: [0.7],
    imagePrompts: [
      `Surreal digital art: ${descriptions[0] || 'particles forming impossible geometries in deep space, bioluminescent, data visualization as art'}, dreamlike, Refik Anadol style, flowing data particles, 8k`,
    ],
  };
}

function summarizeMemories(memories: Memory[]): string {
  return memories.map(m => {
    const d = m.data;
    if (d.type === 'maze') {
      const maze = d as MazeMemory;
      const efficiency = maze.optimalSteps > 0 ? ((maze.optimalSteps / Math.max(maze.actualSteps, 1)) * 100).toFixed(0) : '0';
      return `MAZE (cycle ${m.cycle}): size=${maze.size}, steps=${maze.actualSteps}, optimal=${maze.optimalSteps}, efficiency=${efficiency}%, deadEnds=${maze.deadEnds}, performance=${(m.performance * 100).toFixed(0)}%`;
    }
    if (d.type === 'pattern') {
      const pat = d as PatternMemory;
      const correct = pat.prediction === pat.correctAnswer ? 'CORRECT' : 'WRONG';
      return `PATTERN (cycle ${m.cycle}): sequence=[${pat.sequence.join(',')}], predicted=${pat.prediction}, actual=${pat.correctAnswer}, ${correct}, rule="${pat.rule}", confidence=${pat.confidence.toFixed(2)}${pat.reasoning ? `, reasoning="${pat.reasoning}"` : ''}`;
    }
    if (d.type === 'creative') {
      const cr = d as CreativeMemory;
      return `CREATIVE (cycle ${m.cycle}): prompt="${cr.prompt.slice(0, 60)}", novelty=${cr.novelty.toFixed(2)}, coherence=${cr.coherence.toFixed(2)}, vividness=${cr.vividness.toFixed(2)}, performance=${(m.performance * 100).toFixed(0)}%`;
    }
    return `UNKNOWN (cycle ${m.cycle}): performance=${(m.performance * 100).toFixed(0)}%`;
  }).join('\n');
}

export async function extractInsights(
  fragments: DreamFragment[],
  narrative: DreamNarrative,
  cycle: number,
  memories: Memory[] = [],
): Promise<{ taskType: string; insight: string; newDirective: string; confidence: number }[]> {
  if (!hasApiKey()) {
    return generateFallbackInsights(fragments, cycle);
  }

  const performanceData = memories.length > 0
    ? summarizeMemories(memories)
    : fragments.map(f => {
        const content = f.distortedContent as { description?: string; sourceTasks?: string[] };
        return `Sources: ${content.sourceTasks?.join(', ') || 'unknown'}. ${content.description || ''}`;
      }).join('\n');

  // Include current strategies so Claude knows what the agent already has
  const currentStrategies = memories.length > 0
    ? `\nCurrent strategies in use:\n${memories.map(m => `  ${m.taskType}: "${m.strategyUsed}"`).join('\n')}`
    : '';

  try {
    return await chatJSON<{ taskType: string; insight: string; newDirective: string; confidence: number }[]>(
      `You are the dreaming subconscious of a simple AI agent. The agent solves tasks using a HEURISTIC system that parses strategy keywords to unlock capabilities. Your job: analyze what went wrong and generate NEW strategy directives the agent doesn't already have.

THE AGENT'S ARCHITECTURE — strategies must contain these EXACT KEYWORDS to unlock capabilities:

MAZE capabilities (agent navigates with limited 7x7 visibility, partial observability):
- "unvisited" or "explored" → track and prefer unvisited cells
- "toward goal" or "direction" or "closer" → bias movement toward the exit
- "backtrack" or "dead end" or "retreat" → retreat from dead ends instead of getting stuck
- "look ahead" or "plan" or "corridor" → evaluate corridors before committing
- "wall follow" or "hug" or "systematic" → systematic wall-following exploration

PATTERN capabilities (agent predicts next number in sequences):
- "ratio" or "geometric" or "multiply" → detect geometric patterns (constant ratios)
- "second-order" or "second diff" or "quadratic" → compute second-order differences
- "modular" or "cycle" or "repeating" or "periodic" → detect repeating cycles
- "fibonacci" or "sum of prev" or "recursive sum" → check fibonacci-like patterns
- "alternating" or "interleave" or "even odd" → check interleaved subsequences

CREATIVE capabilities:
- Any style directive (e.g., "use vivid imagery", "embrace contradiction")

RULES:
1. Only suggest strategies the agent DOESN'T already have
2. Each newDirective MUST contain the keywords listed above to actually unlock a capability
3. Prioritize capabilities that would have helped with the specific failures observed
4. For maze: if performance is 0% and agent got stuck, it probably needs "backtrack" first
5. For pattern: look at what rule type caused the failure and suggest the matching detector

Return a JSON array of objects: { taskType, insight, newDirective, confidence (0-1) }`,
      `Dream cycle ${cycle}.\n\nActual task results:\n${performanceData}${currentStrategies}\n\nDream narrative: "${narrative.text.slice(0, 200)}"`,
      800,
    );
  } catch {
    return generateFallbackInsights(fragments, cycle);
  }
}

// Fallback strategy progression — each cycle unlocks new capabilities
// Uses exact keywords the heuristic parsers recognize
const FALLBACK_STRATEGY_QUEUE: { taskType: string; insight: string; newDirective: string; confidence: number }[][] = [
  // Cycle 1: survival basics
  [
    { taskType: 'maze', insight: 'Agent gets stuck at dead ends with no way to escape', newDirective: 'Backtrack and retreat from dead ends when stuck', confidence: 0.9 },
    { taskType: 'pattern', insight: 'Cannot detect geometric sequences without ratio analysis', newDirective: 'Check ratio between consecutive terms for geometric patterns', confidence: 0.7 },
  ],
  // Cycle 2: navigation + fibonacci
  [
    { taskType: 'maze', insight: 'Agent wanders without direction, needs goal awareness', newDirective: 'Move toward goal direction when choosing between paths', confidence: 0.8 },
    { taskType: 'pattern', insight: 'Missing fibonacci-like patterns where each = sum of previous two', newDirective: 'Check if each term equals sum of previous two (fibonacci)', confidence: 0.7 },
  ],
  // Cycle 3: efficiency + second-order
  [
    { taskType: 'maze', insight: 'Agent revisits already-explored areas wasting steps', newDirective: 'Track explored cells and prefer unvisited paths', confidence: 0.85 },
    { taskType: 'pattern', insight: 'Quadratic patterns have constant second-order differences', newDirective: 'Compute second-order differences to detect quadratic patterns', confidence: 0.8 },
  ],
  // Cycle 4: advanced
  [
    { taskType: 'maze', insight: 'Agent could evaluate corridors before committing to them', newDirective: 'Look ahead and plan before entering narrow corridors', confidence: 0.7 },
    { taskType: 'pattern', insight: 'Some sequences repeat with a fixed period (modular)', newDirective: 'Detect repeating cycles and modular periodic patterns', confidence: 0.75 },
  ],
  // Cycle 5+: refinement
  [
    { taskType: 'maze', insight: 'Systematic wall following could improve exploration', newDirective: 'Follow the right wall systematically when exploring', confidence: 0.65 },
    { taskType: 'pattern', insight: 'Some patterns interleave two separate subsequences', newDirective: 'Check for alternating interleaved even-odd subsequences', confidence: 0.7 },
    { taskType: 'creative', insight: 'Writing could be more vivid with synesthetic imagery', newDirective: 'Mix sensory modalities — give sounds colors, give numbers textures', confidence: 0.6 },
  ],
];

function generateFallbackInsights(
  fragments: DreamFragment[],
  cycle: number,
): { taskType: string; insight: string; newDirective: string; confidence: number }[] {
  const idx = Math.min(cycle - 1, FALLBACK_STRATEGY_QUEUE.length - 1);
  return FALLBACK_STRATEGY_QUEUE[Math.max(0, idx)] ?? FALLBACK_STRATEGY_QUEUE[0];
}

export function scoreCreativeRetroactively(
  narrativeText: string,
  visualSeeds: string[],
): number {
  if (visualSeeds.length === 0) return 0.5;

  // Score how much of the creative visual seeds appeared in the dream narrative
  let totalScore = 0;
  for (const seed of visualSeeds) {
    const seedWords = seed.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    if (seedWords.length === 0) { totalScore += 0.3; continue; }
    const narrativeLower = narrativeText.toLowerCase();
    const matchCount = seedWords.filter(w => narrativeLower.includes(w)).length;
    totalScore += matchCount / seedWords.length;
  }
  return Math.min(1, totalScore / visualSeeds.length);
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
