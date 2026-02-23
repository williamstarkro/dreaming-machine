export type Phase = 'IDLE' | 'WAKE' | 'DROWSY' | 'REM' | 'WAKING';

export type TaskType = 'maze' | 'pattern' | 'creative';

export interface Memory {
  id: string;
  cycle: number;
  taskType: TaskType;
  timestamp: number;
  data: MazeMemory | PatternMemory | CreativeMemory;
  performance: number; // 0-1
  emotionalValence: number; // -1 (frustration) to +1 (satisfaction)
  surprisal: number; // 0-1, how unexpected the result was
  strategyUsed: string;
}

export interface MazeMemory {
  type: 'maze';
  size: number;
  path: [number, number][];
  deadEnds: number;
  optimalSteps: number;
  actualSteps: number;
  wallMap: boolean[][];
}

export interface PatternMemory {
  type: 'pattern';
  sequence: number[];
  prediction: number;
  correctAnswer: number;
  rule: string;
  confidence: number;
  reasoning?: string;
}

export interface CreativeMemory {
  type: 'creative';
  prompt: string;
  output: string;
  novelty: number;
  coherence: number;
  vividness: number;
  visualSeed?: string;
}

export interface DreamFragment {
  sourceMemories: string[]; // memory IDs
  distortedContent: unknown;
  emotionalValence: number;
  noveltyScore: number;
  visualElements: VisualElement[];
}

export interface VisualElement {
  type: 'shape' | 'color' | 'movement' | 'text' | 'image';
  description: string;
  intensity: number; // 0-1
  position?: { x: number; y: number; z: number };
}

export interface DreamNarrative {
  text: string;
  visualElements: VisualElement[];
  emotionalArc: number[]; // valence over time
  insightMoments: number[]; // timestamps (0-1 normalized)
  imagePrompts: string[];
}

export interface DreamSequence {
  cycle: number;
  fragments: DreamFragment[];
  narrative: DreamNarrative;
  imageUrls: string[];
  strategyUpdates: StrategyUpdate[];
}

export interface StrategyUpdate {
  taskType: TaskType;
  insight: string;
  newDirective: string;
  confidence: number;
}

export interface TaskResult {
  taskType: TaskType;
  performance: number;
  memory: Memory;
}

export interface AgentStrategy {
  maze: string[];
  pattern: string[];
  creative: string[];
}

export interface EmotionalState {
  valence: number; // -1 to 1
  arousal: number; // 0 to 1
  novelty: number; // 0 to 1
}

export interface PhaseTransition {
  from: Phase;
  to: Phase;
  progress: number; // 0-1
}
