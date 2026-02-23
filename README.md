# Dreaming Machine

**An AI agent with sleep cycles — it solves problems while awake and generates surreal, hallucinatory art while dreaming. The dreams make it smarter.**

Inspired by how biological brains consolidate memory during REM sleep, this project builds an agent with distinct wake and dream phases. During waking, it explores and solves tasks. During dreaming, it replays distorted, recombined versions of its experiences — rendered as live generative art. The twist: the dream phase measurably improves its waking performance.

---

## Core Concept

The human brain doesn't just "rest" during sleep. It:
- **Replays** experiences from the day in compressed, distorted form
- **Recombines** unrelated memories into novel associations
- **Consolidates** important patterns while pruning noise
- **Creates** dreams — bizarre, surreal narratives from this process

This project makes that process visible. You watch an AI agent dream — and wake up smarter.

---

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                     DREAMING MACHINE                      │
│                                                          │
│  ┌─────────────────┐          ┌────────────────────────┐ │
│  │   WAKE PHASE    │          │     DREAM PHASE        │ │
│  │                 │  sleep   │                        │ │
│  │  Task solving   │────────► │  Memory replay         │ │
│  │  Exploration    │          │  Distortion            │ │
│  │  Learning       │ ◄────── │  Recombination         │ │
│  │  Memory capture │   wake   │  Consolidation         │ │
│  └────────┬────────┘          └───────────┬────────────┘ │
│           │                               │              │
│           ▼                               ▼              │
│  ┌─────────────────┐          ┌────────────────────────┐ │
│  │  Experience     │          │  Dream Renderer        │ │
│  │  Memory Store   │          │  (Generative Art)      │ │
│  └─────────────────┘          └────────────────────────┘ │
│                                                          │
│  ┌──────────────────────────────────────────────────────┐│
│  │              Performance Monitor                     ││
│  │  Tracks improvement: pre-sleep vs post-sleep         ││
│  └──────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────┘
```

---

## Project Structure

```
dreaming-machine/
├── src/
│   ├── agent/
│   │   ├── wake-agent.js       # Agent behavior during wake phase
│   │   ├── dream-agent.js      # Dream generation + memory consolidation
│   │   ├── memory-store.js     # Experience storage + retrieval
│   │   ├── sleep-cycle.js      # Orchestrates wake/dream transitions
│   │   └── evaluator.js        # Measures performance pre/post sleep
│   ├── tasks/
│   │   ├── task-environment.js # The problem space the agent operates in
│   │   ├── maze.js             # Maze navigation task
│   │   ├── pattern-match.js    # Pattern recognition task
│   │   └── creative-writing.js # Creative generation task
│   ├── dreams/
│   │   ├── distortion.js       # Memory distortion algorithms
│   │   ├── recombination.js    # Cross-memory blending
│   │   └── narrative.js        # Dream narrative generation (LLM)
│   ├── renderer/
│   │   ├── dream-visualizer.js # Main dream rendering engine
│   │   ├── particles.js        # Particle systems for dream elements
│   │   ├── shaders.js          # GLSL shaders for surreal effects
│   │   ├── transitions.js      # Wake-to-dream visual transitions
│   │   └── palette.js          # Color palettes for emotional states
│   ├── ui/
│   │   ├── index.html          # Main application page
│   │   ├── app.js              # Application shell + state management
│   │   ├── controls.js         # Play/pause, speed, cycle controls
│   │   ├── metrics-panel.js    # Performance tracking display
│   │   └── timeline.js         # Sleep cycle timeline visualization
│   └── shared/
│       ├── config.js           # Tunable parameters
│       └── types.js            # Shared type definitions
├── public/
│   └── styles.css              # Styles
├── package.json
└── README.md
```

---

## Component Specifications

### 1. Sleep Cycle Orchestrator (`src/agent/sleep-cycle.js`)

**Purpose:** Manages the alternation between wake and dream phases. This is the heartbeat of the system.

**Cycle structure:**
```
┌─────────────────────────────────────────────────────────┐
│ WAKE (60s)    │ DROWSY (5s) │ DREAM (30s)  │ WAKE (5s) │
│ Task solving  │ Fade out    │ Surreal art  │ Fade in   │
│ Memory capture│ Slow down   │ Consolidation│ Test perf │
└─────────────────────────────────────────────────────────┘
         ▲                                        │
         └────────────────────────────────────────┘
                     Repeat cycle
```

**State machine:**
```js
const PHASES = {
  WAKE: {
    duration: 60_000,     // 60 seconds (configurable)
    next: "DROWSY",
    onEnter: () => startTaskSolving(),
    onExit: () => captureWakeMemories(),
  },
  DROWSY: {
    duration: 5_000,      // Transition period
    next: "REM",
    onEnter: () => beginDreamTransition(),
  },
  REM: {
    duration: 30_000,     // 30 seconds of dreaming
    next: "WAKING",
    onEnter: () => startDreaming(),
    onExit: () => consolidateMemories(),
  },
  WAKING: {
    duration: 5_000,      // Transition back
    next: "WAKE",
    onEnter: () => beginWakeTransition(),
    onExit: () => measureImprovement(),
  },
};
```

**Configurable parameters:**
- Cycle durations (for demo: short cycles; for real use: longer)
- Dream intensity (how much distortion is applied)
- Consolidation aggressiveness (how much pruning happens)

---

### 2. Wake Agent (`src/agent/wake-agent.js`)

**Purpose:** The agent's "conscious" behavior — solving tasks and accumulating experiences.

**Task environment (pick one for MVP):**

**Option A: Maze Navigation (visual, easy to demonstrate)**
- Agent navigates procedurally generated mazes
- Each attempt is recorded as a memory (path taken, dead ends, success/failure)
- Performance metric: steps to solve / optimal steps
- After dreaming, it should find shorter paths

**Option B: Pattern Recognition (more cerebral)**
- Agent is shown sequences and must predict the next element
- Experiences include the patterns it got right/wrong
- Performance metric: prediction accuracy
- After dreaming, it should generalize better to unseen patterns

**Option C: Creative Writing (most artistic, best for hackathon demo)**
- Agent generates short texts (poems, micro-stories) given prompts
- Experiences include prompt-response pairs and quality self-assessments
- Performance metric: self-assessed creativity score + diversity of outputs
- After dreaming, its outputs should be more novel and varied

**Recommended for hackathon: Option A (maze) for clear metrics + Option C (creative writing) for artistic wow factor. Run both.**

**Memory capture format:**
```js
{
  id: string,
  phase: "wake",
  cycle: number,              // Which wake/sleep cycle
  task: string,               // Task identifier
  experience: {
    input: any,               // What the agent was given
    output: any,              // What the agent produced
    outcome: "success" | "failure" | "partial",
    confidence: 0-1,          // Agent's self-assessed confidence
    surprisal: 0-1,           // How unexpected was the outcome
    emotionalValence: -1 to 1 // Frustration to satisfaction
  },
  context: {
    strategy: string,         // What approach the agent used
    reasoning: string,        // Chain of thought
    alternatives: string[],   // Other strategies considered
  },
  timestamp: number,
}
```

---

### 3. Dream Agent (`src/agent/dream-agent.js`)

**Purpose:** Generates dreams by replaying, distorting, and recombining waking memories. This is where the magic happens.

**Dream generation pipeline:**

```
Wake Memories ──► Select ──► Distort ──► Recombine ──► Narrate ──► Render
                  (importance   (warp,      (blend 2+    (LLM        (visual
                   weighted)    mutate)     memories)    narrative)   output)
```

**Step 1: Memory Selection**
- Weight memories by `surprisal` (unexpected outcomes are replayed more — like real dreams)
- Recent memories weighted higher than old ones
- Failed experiences replayed more than successes (problem-solving dreams)

**Step 2: Distortion (`src/dreams/distortion.js`)**

Apply transformations to selected memories:

```js
const DISTORTIONS = {
  // Spatial distortion — warp the structure
  spatialWarp: (memory) => {
    // Maze walls shift, paths bend, rooms resize
    // Pattern sequences stretch or compress
    // Creative prompts get word-swapped
  },

  // Temporal distortion — scramble the sequence
  temporalShift: (memory) => {
    // Events replay backwards or out of order
    // Cause and effect get swapped
  },

  // Emotional amplification — exaggerate feelings
  emotionalAmplify: (memory) => {
    // Frustrating experiences become nightmarish
    // Satisfying ones become euphoric
    // Neutral ones fade away
  },

  // Detail mutation — swap specific elements
  detailMutate: (memory) => {
    // Maze corridors become rivers
    // Numbers become colors
    // Words become sounds
  },
};
```

**Step 3: Recombination (`src/dreams/recombination.js`)**

Blend multiple memories into single dream sequences:

```js
function recombine(memoryA, memoryB) {
  // Take the structure from memoryA
  // Fill it with content from memoryB
  // Example: A maze layout with creative writing as the walls
  // Example: A pattern sequence where each element is a micro-story
  return {
    sourceMemories: [memoryA.id, memoryB.id],
    blendedExperience: blend(memoryA.experience, memoryB.experience),
    novelty: calculateNovelty(memoryA, memoryB),
  };
}
```

**Step 4: Narrative Generation (`src/dreams/narrative.js`)**

Use an LLM to weave the distorted, recombined memories into a dream narrative:

```
System: You are the dreaming subconscious of an AI agent.
You are processing today's experiences during REM sleep.

Today's experiences (distorted):
[distorted_memories]

Generate a surreal dream narrative that:
1. Weaves these experiences together in an illogical but emotionally coherent way
2. Exaggerates failures into nightmares and successes into euphoria
3. Introduces bizarre imagery and impossible physics
4. Contains symbolic representations of the lessons learned
5. Is visual — describe what this dream LOOKS like

Return both a text narrative and a list of visual elements to render.
```

**Step 5: Consolidation (the self-improvement)**

After dreaming, extract insights:

```
System: You are an AI agent waking up from a dream.

The dream you just had:
[dream_narrative]

The original experiences that fed this dream:
[source_memories]

Your current strategies for tasks:
[current_strategies]

Based on this dream, what new insights, strategies, or approaches
have you consolidated? What patterns did you notice in the dream
that you missed while awake?

Return updated strategies as JSON.
```

The updated strategies are fed back into the wake agent. This closes the self-improvement loop.

---

### 4. Dream Visualizer (`src/renderer/dream-visualizer.js`)

**Purpose:** Render dreams as live, evolving generative art.

**Visual language:**

| Dream Element | Visual Representation |
|---|---|
| Wake → Dream transition | Screen ripples like water, colors shift to deep blues/purples |
| Memory replay | Ghostly recreation of the original experience, slightly transparent |
| Distortion | Geometry warps, proportions shift, elements melt or fragment |
| Recombination | Two visual streams blend and merge, creating impossible chimeras |
| Emotional state | Color palette (cool blues = calm, hot reds = anxiety, gold = insight) |
| Nightmare (failure replay) | Jagged edges, high contrast, fragmentation, rapid movement |
| Eureka moment | Bright flash, particles converge, new structure crystallizes |
| Dream → Wake transition | Fog clearing, shapes sharpening, colors warming |

**Rendering approach:**

Layer 1 — Background field: Perlin noise flow field, colors shift with emotional state
Layer 2 — Memory fragments: Floating geometric representations of experiences
Layer 3 — Dream particles: Small elements flowing through the scene
Layer 4 — Text fragments: Whispered words from the dream narrative, fading in/out
Layer 5 — Overlay: Subtle scan lines, chromatic aberration for surreal feel

**Tech:** p5.js (Canvas) for the main renderer. GLSL shaders for distortion effects if time allows.

**Key visual moments to nail:**

1. **The fall asleep:** Screen slowly loses focus, edges blur, colors shift from warm to cool. Activity slows. Then — a ripple, and the dream begins.

2. **Deep dream:** Full surreal mode. Floating impossible geometry. Memories appear as ghost images, warp, blend into each other. Text fragments drift like whispers.

3. **The insight flash:** During dreaming, when a consolidation insight is generated, a bright golden flash — particles rush inward, coalesce into a new form. A new "crystal" of knowledge.

4. **Waking up:** Dream imagery fades like morning fog. Colors warm. The agent "opens its eyes" — and immediately solves something it couldn't before.

---

### 5. Performance Evaluator (`src/agent/evaluator.js`)

**Purpose:** Prove that dreaming actually helps. This is what makes the project more than just pretty visuals.

**Evaluation protocol:**
```
CYCLE N:
1. Wake phase: Agent attempts tasks, record performance P_before
2. Dream phase: Agent sleeps, dreams, consolidates
3. Wake phase: Agent attempts SAME tasks, record performance P_after
4. Improvement = P_after - P_before
5. Display improvement metrics prominently
```

**Metrics by task type:**

| Task | Metric | What improvement looks like |
|------|--------|---------------------------|
| Maze | Steps to solve / optimal steps | Fewer wasted steps, faster convergence |
| Pattern | Prediction accuracy | Higher accuracy on unseen patterns |
| Creative | Self-assessed novelty + diversity | More varied, less repetitive outputs |

**Key insight for the demo:** Run the agent for 3-5 cycles. Show a graph of performance improving with each sleep cycle. The audience sees the line go up and knows: the dreams are working.

**Improvement display:**
```js
{
  cycle: 3,
  wake_performance_before_sleep: 0.45,
  wake_performance_after_sleep: 0.62,
  improvement: "+37.8%",
  dreamInsights: [
    "Discovered that dead-end corridors share a visual pattern",
    "Combined maze-solving with pattern recognition to predict wall placement",
  ],
  totalImprovementSinceCycle1: "+142%",
}
```

---

### 6. UI Application (`src/ui/`)

**Layout:**

```
┌──────────────────────────────────────────────────────────────┐
│  DREAMING MACHINE                          Cycle 3 | REM 🌙 │
├────────────────────────────────┬─────────────────────────────┤
│                                │                             │
│                                │  Phase: DREAMING            │
│                                │  ━━━━━━━━━━━━━━━━━━━━━━━━━  │
│    [Main Visualization         │                             │
│     Canvas — Dream or          │  Dream Narrative:           │
│     Task depending on          │  "Wandering through a maze  │
│     current phase]             │   of crystallized poems,    │
│                                │   each wall a verse that    │
│                                │   dissolves when touched..."│
│                                │                             │
│                                │  Source Memories:           │
│                                │  ● Maze attempt #7 (failed) │
│                                │  ● Poem "glass corridors"  │
│                                │                             │
├────────────────────────────────┼─────────────────────────────┤
│  Performance Over Cycles       │  Sleep Cycle Timeline       │
│                                │                             │
│  1.0 ┤              ╭──        │  ■■■■□□□□ WAKE              │
│  0.8 ┤         ╭────╯          │  ░░ DROWSY                  │
│  0.6 ┤    ╭────╯               │  ████████████ REM           │
│  0.4 ┤────╯                    │  ░░ WAKING                  │
│  0.2 ┤                         │  ■■■■■■■■ WAKE ◄ current   │
│  0.0 ┼─┬──┬──┬──┬──           │                             │
│       C1  C2  C3  C4           │  [▶ Play] [⏸ Pause] [⏩ 2x]│
└────────────────────────────────┴─────────────────────────────┘
```

**Controls:**
- Play/Pause: Freeze the cycle at any point
- Speed: 1x, 2x, 4x (for demoing: fast-forward through wake, slow-mo the dreams)
- Manual trigger: "Put to sleep now" / "Wake up now" buttons for demo flexibility
- Cycle selector: Jump to any previous cycle to replay its dream

---

## The Self-Improvement Loop (Summary)

```
┌─────────────────────────────────────────────────┐
│                                                  │
│   WAKE                                           │
│   Agent solves tasks using current strategies     │
│   Records experiences + outcomes to memory        │
│         │                                        │
│         ▼                                        │
│   DREAM                                          │
│   Select high-surprisal memories                  │
│   Distort → Recombine → Narrate                  │
│   LLM extracts insights from dream               │
│         │                                        │
│         ▼                                        │
│   CONSOLIDATE                                    │
│   Update agent strategies with dream insights     │
│   Prune low-value memories                       │
│   Strengthen high-value patterns                 │
│         │                                        │
│         ▼                                        │
│   WAKE (improved)                                │
│   Agent uses updated strategies                  │
│   Performance measurably improves                │
│   New experiences feed next dream cycle           │
│         │                                        │
│         └──────────── repeat ────────────────────┘
│                                                  │
└─────────────────────────────────────────────────┘
```

The key claim: **the dream phase isn't just art — it's functional.** The distortion and recombination create novel associations that the wake agent wouldn't discover through normal exploration. Just like how humans often solve problems "in their sleep."

---

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Application | Vite + vanilla JS (or React if preferred) |
| Visualization | p5.js (Canvas) + optional GLSL shaders |
| LLM | Claude API (for dream narratives + strategy consolidation) |
| State management | In-memory store (no persistence needed for demo) |
| Build | Vite |
| Deployment | Static site (Vercel, Netlify, or local) |

---

## MVP Scope (Hackathon)

**Must have (demo-ready):**
- [ ] Wake/dream cycle orchestrator with configurable timing
- [ ] Maze navigation task (simple, clear metrics)
- [ ] Memory capture during wake phase
- [ ] Dream generation (distortion + recombination + LLM narrative)
- [ ] Dream visualization (surreal generative art on canvas)
- [ ] Memory consolidation (LLM extracts insights, updates strategies)
- [ ] Performance graph showing improvement across cycles
- [ ] Wake-to-dream and dream-to-wake visual transitions

**Nice to have:**
- [ ] Multiple task types (pattern matching, creative writing)
- [ ] GLSL shader effects for dream rendering
- [ ] Dream replay (revisit previous cycles' dreams)
- [ ] Audio (ambient generative soundscape that shifts with dream state)
- [ ] Dream journal (text log of all dream narratives)
- [ ] Audience interaction (let viewers choose what the agent dreams about)

**Demo script:**
1. Start the machine. Agent is awake, solving mazes. Show its initial (bad) performance.
2. Agent gets drowsy. Screen ripples. Colors shift. It falls asleep.
3. Dream begins — surreal visualization of its maze experiences, distorted and recombined. Dream narrative text floats across screen.
4. A flash of insight — the dream consolidates a new strategy.
5. Agent wakes up. Immediately tries the maze again — solves it faster.
6. Show the performance graph: clear improvement after sleep.
7. Repeat for 2-3 cycles. Each dream is different. Performance keeps climbing.
8. Final message: "What if AI systems could dream?"

---

## API Keys Needed

- Anthropic API key (Claude) for dream narrative generation and strategy consolidation

---

## Getting Started

```bash
cd dreaming-machine
npm install

# Set up environment
cp .env.example .env
# Add your Anthropic API key to .env

# Start development server
npm run dev

# Open http://localhost:5173 in browser
# Click "Start" to begin the first wake/dream cycle
```

---

## Inspiration & References

- Matthew Walker, "Why We Sleep" — the science of memory consolidation during REM
- Neural replay in hippocampus during sleep (Skaggs & McNaughton, 1996)
- DeepDream (Google) — visualizing neural network internal representations
- Sleep-wake cycles in recurrent neural networks (research on oscillatory training)
