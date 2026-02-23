import type { DreamSequence, DreamFragment, StrategyUpdate, CreativeMemory } from '../shared/types';
import { MemoryStore } from './memory-store';
import { distortMemory } from '../dreams/distortion';
import { recombine, soloFragment } from '../dreams/recombination';
import { generateDreamNarrative, extractInsights, scoreCreativeRetroactively } from '../dreams/narrative';
import { generateDreamImages } from '../dreams/image-gen';
import { CONFIG } from '../shared/config';
import { events } from '../shared/events';

export class DreamAgent {
  private memoryStore: MemoryStore;

  constructor(memoryStore: MemoryStore) {
    this.memoryStore = memoryStore;
  }

  async runDreamPhase(cycle: number): Promise<DreamSequence> {
    console.log(`[DreamAgent] Starting dream phase, cycle ${cycle}`);

    // 1. Select memories (weighted by surprisal, recency, failure)
    const memories = this.memoryStore.getWeighted(CONFIG.dream.maxFragments + 2);
    if (memories.length === 0) {
      console.warn('[DreamAgent] No memories to dream about');
      return this.emptyDream(cycle);
    }
    console.log(`[DreamAgent] Selected ${memories.length} memories for dreaming`);

    // Emit dream:sources so visualizer can show memory archaeology labels
    const sources = memories.map(m => {
      const snippet = m.data.type === 'maze'
        ? `${(m.data as any).size}x${(m.data as any).size} maze`
        : m.data.type === 'pattern'
        ? `[${(m.data as any).sequence?.slice(0, 4).join(',')}...]`
        : (m.data as CreativeMemory).output?.slice(0, 40) || 'creative';
      return { taskType: m.taskType, cycle: m.cycle, performance: m.performance, snippet };
    });
    events.emit('dream:sources', { sources });

    // Collect visual seeds from creative memories
    const visualSeeds = memories
      .filter(m => m.data.type === 'creative')
      .map(m => (m.data as CreativeMemory).visualSeed)
      .filter((s): s is string => !!s);

    // 2. Apply distortions
    const distorted = memories.map(m => distortMemory(m));
    console.log(`[DreamAgent] Applied distortions to ${distorted.length} memories`);

    // 3. Recombine across memories
    const fragments: DreamFragment[] = [];

    // Cross-task pairs
    const pairs = this.memoryStore.getCrossTaskPairs();
    for (const [a, b] of pairs) {
      const da = distorted.find(d => d.original.id === a.id) ?? distortMemory(a);
      const db = distorted.find(d => d.original.id === b.id) ?? distortMemory(b);
      fragments.push(recombine(da, db));
    }

    // Solo fragments from remaining distorted memories
    for (const d of distorted) {
      if (fragments.length >= CONFIG.dream.maxFragments) break;
      if (!fragments.some(f => f.sourceMemories.includes(d.original.id))) {
        fragments.push(soloFragment(d));
      }
    }

    // Emit fragments
    for (const f of fragments) {
      events.emit('dream:fragment', f);
    }

    console.log(`[DreamAgent] Created ${fragments.length} dream fragments`);

    // 4. Generate narrative + images (pass visual seeds so dream weaves in creative output)
    const narrative = await generateDreamNarrative(fragments, cycle, visualSeeds);
    events.emit('dream:narrative', narrative);

    // Score creative output retroactively based on dream integration
    if (visualSeeds.length > 0) {
      const creativeScore = scoreCreativeRetroactively(narrative.text, visualSeeds);
      console.log(`[DreamAgent] Retroactive creative score: ${(creativeScore * 100).toFixed(0)}%`);
    }

    const imageUrls = await generateDreamImages(narrative, CONFIG.dream.imagesPerCycle);

    // Emit insight moments
    for (const moment of narrative.insightMoments) {
      events.emit('dream:insight', {
        moment,
        description: `Insight at ${(moment * 100).toFixed(0)}% through dream`,
      });
    }

    // 5. Consolidate: extract strategy improvements using actual performance data
    const rawInsights = await extractInsights(fragments, narrative, cycle, memories);
    const strategyUpdates: StrategyUpdate[] = rawInsights.map(i => ({
      taskType: i.taskType as 'maze' | 'pattern' | 'creative',
      insight: i.insight,
      newDirective: i.newDirective,
      confidence: i.confidence,
    }));

    events.emit('dream:consolidation', strategyUpdates);
    console.log(`[DreamAgent] Extracted ${strategyUpdates.length} strategy updates`);

    events.emit('dream:complete', { cycle });

    return {
      cycle,
      fragments,
      narrative,
      imageUrls,
      strategyUpdates,
    };
  }

  private emptyDream(cycle: number): DreamSequence {
    return {
      cycle,
      fragments: [],
      narrative: {
        text: 'The void hums quietly. No memories yet to dream.',
        visualElements: [],
        emotionalArc: [0],
        insightMoments: [],
        imagePrompts: [],
      },
      imageUrls: [],
      strategyUpdates: [],
    };
  }
}
