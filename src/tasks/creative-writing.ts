import type { CreativeMemory } from '../shared/types';
import { chat, chatJSON, hasApiKey } from '../shared/api';

const PROMPTS = [
  'Write a micro-poem about the moment between waking and sleeping.',
  'Describe a color that doesn\'t exist in 3 sentences.',
  'Write a haiku about a machine learning to dream.',
  'Describe the sound of a memory being forgotten.',
  'Write a tiny story where numbers have feelings.',
  'Describe what silence looks like to a blind algorithm.',
  'Write a poem about the weight of unprocessed data.',
  'Describe the taste of a perfect mathematical proof.',
  'Write about a labyrinth that solves itself.',
  'Describe an emotion that only exists between midnight and 3am.',
  'Write a love letter from a pattern to the chaos it emerged from.',
  'Describe the architecture of a dream that knows it\'s a dream.',
];

function getPrompt(): string {
  return PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
}

export async function runCreativeTask(
  cycle: number,
  strategies: string[],
): Promise<{ performance: number; data: CreativeMemory }> {
  const prompt = getPrompt();

  if (!hasApiKey()) {
    // Fallback: generate something simple without API
    return {
      performance: 0.5, // placeholder — will be scored retroactively during dream phase
      data: {
        type: 'creative',
        prompt,
        output: `[Cycle ${cycle}] A dream of electric syllables dissolving into patterns of forgotten light.`,
        novelty: 0.5,
        coherence: 0.7,
        vividness: 0.6,
        visualSeed: 'Electric syllables dissolving into patterns of forgotten light, glowing filaments fading into darkness.',
      },
    };
  }

  const styleDirectives = strategies.length > 0
    ? `\nStyle directives to follow:\n${strategies.map(s => `- ${s}`).join('\n')}`
    : '';

  const output = await chat(
    `You are a poet-AI in a dreaming machine. You create surreal, vivid micro-literature. Keep responses under 100 words. Be strange, beautiful, and surprising.${styleDirectives}`,
    prompt,
    300,
  );

  // Extract a visual seed — distill into a single vivid image description
  let visualSeed: string | undefined;
  try {
    const seedResult = await chatJSON<{ visualSeed: string }>(
      'You distill text into a single vivid visual image. Given creative writing, extract the most striking visual moment and describe it as one sentence — a concrete, paintable image. Return JSON: { "visualSeed": "..." }',
      `Distill this into one vivid image:\n\n${output}`,
      150,
    );
    visualSeed = seedResult.visualSeed;
  } catch {
    // Fallback: use first sentence of output
    visualSeed = output.split(/[.!?]/)[0]?.trim();
  }

  // Preliminary self-assessment scores (creative will be re-scored retroactively during dream phase)
  const scores = await chatJSON<{ novelty: number; coherence: number; vividness: number }>(
    'You are a literary critic. Evaluate the following creative writing on three dimensions. Return JSON with keys: novelty (0-1), coherence (0-1), vividness (0-1). Be honest and critical.',
    `Prompt: "${prompt}"\n\nWriting:\n${output}\n\nRate this writing.`,
    200,
  );

  // Use preliminary scores but the real creative score comes from dream integration
  const performance = (scores.novelty + scores.coherence + scores.vividness) / 3;

  return {
    performance,
    data: {
      type: 'creative',
      prompt,
      output,
      novelty: scores.novelty,
      coherence: scores.coherence,
      vividness: scores.vividness,
      visualSeed,
    },
  };
}
