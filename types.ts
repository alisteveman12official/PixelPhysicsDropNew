export type ToolType = 'square' | 'circle' | 'triangle' | 'pentagon' | 'divide' | 'eraser' | 'slice' | 'image' | 'hand' | 'smoother' | 'gradient' | 'staticsquare' | 'water';

export type RenderMode = 'smooth' | 'pixel';

export interface GameSettings {
  spawnSize: number;
  gravity: number;
  restitution: number; // Bounciness
  timeScale: number;
  minSplitSize: number;
  deviceGravity: boolean;
  pixelResolution: number;
  iGiveUp: boolean;
  iStink: boolean;
  iUnsee: boolean;
  isPaused: boolean;
  color1: string;
  color2: string;
  gradientType: 'linear' | 'radial';
  betaFeatures?: boolean;
  waterSize?: number;
  staticRotationStep?: number;
  autounfix?: boolean;
}

export interface GameState {
  tool: ToolType;
  mode: RenderMode;
  objectCount: number;
  settings: GameSettings;
}

