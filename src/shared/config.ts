export const CONFIG = {
  // Sleep cycle durations (ms)
  cycle: {
    wake: 60_000,
    drowsy: 5_000,
    rem: 30_000,
    waking: 5_000,
  },

  // Speed multiplier
  speed: 1,

  // Particle system
  particles: {
    count: 750_000,
    countFallback: 200_000, // WebGL2
    baseSize: 2.0,
    maxSpeed: 2.0,
    flowStrength: 0.5,
    turbulence: 0.3,
    respawnRate: 0.002,
    colorLerp: 0.02,
  },

  // Flow field
  flowField: {
    resolution: 64,
    noiseScale: 0.004,
    noiseSpeed: 0.0003,
    curlEpsilon: 0.001,
  },

  // Dream parameters
  dream: {
    intensity: 0.5, // increases with cycles
    intensityGrowth: 0.1,
    maxIntensity: 1.0,
    distortionLevels: 4,
    maxFragments: 5,
    imagesPerCycle: 2,
    narrativeStreamDelay: 80, // ms between words
  },

  // Tasks
  tasks: {
    mazeBaseSize: 21,
    mazeSizeGrowth: 4,
    maxMazeSize: 51,
    patternMinLength: 7,
    patternMaxLength: 14,
    tasksPerWake: 3,
  },

  // Rendering
  renderer: {
    bloomStrength: 0.8,
    bloomThreshold: 0.6,
    bloomRadius: 0.4,
    chromaticAberration: 0.002,
    filmGrain: 0.05,
    vignetteIntensity: 0.3,
    dofFocalLength: 50,
    dofBokehScale: 2.0,
  },

  // Camera
  camera: {
    fov: 60,
    near: 0.1,
    far: 1000,
    distance: 80,
    driftSpeed: 0.0002,
    driftAmount: 5,
  },

  // Transitions
  transitions: {
    fallAsleep: 5_000,
    deepDreamEntry: 2_000,
    insightFlash: 3_000,
    wakeUp: 5_000,
  },

  // Overlay
  overlay: {
    fadeInTime: 500,
    fadeOutDelay: 3_000,
    fadeOutTime: 1_500,
  },

  // Colors (emotional state mapping)
  colors: {
    calm: { r: 0.1, g: 0.15, b: 0.4 },      // deep blue
    anxiety: { r: 0.8, g: 0.1, b: 0.05 },     // burning red
    insight: { r: 1.0, g: 0.85, b: 0.3 },      // molten gold
    deepSleep: { r: 0.02, g: 0.02, b: 0.05 },  // void black
    neutral: { r: 0.3, g: 0.25, b: 0.5 },      // muted purple
    euphoria: { r: 0.4, g: 0.9, b: 1.0 },      // electric cyan
    wonder: { r: 0.6, g: 0.3, b: 0.9 },        // vivid purple
  },
} as const;

// Mutable runtime state
export const runtime = {
  speed: 1,
  paused: false,
  cycle: 0,
  currentPhase: 'IDLE' as string,
  isWebGPU: false,
};
