/** Types for the vendored thinking-orbs engine (only the parts Alfred uses). */
export type OrbState = "working" | "searching" | "solving" | "listening" | "connecting" | "weaving" | "composing" | "breathing" | "shaping";
export type OrbSize = 64 | 32 | 20;
export type ModeKey = "orbits" | "globe" | "rubik" | "wave" | "web" | "braid" | "ribbon" | "ring" | "morph";
export interface ModeOpts {
  [key: string]: number | undefined;
}
export interface Dot {
  x: number;
  y: number;
  z: number;
  r: number;
  /** Ink value: 0 = darkest ink on paper. */
  white: number;
  a?: number;
}
export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  white: number;
  a?: number;
  w: number;
}
export interface OrbFrame {
  dots: Dot[];
  lines: Line[];
}
export type ModeFrame = (size: number, t: number, opts: ModeOpts) => OrbFrame;
export interface Resolved {
  mode: ModeKey;
  speed: number;
  opts: ModeOpts;
}
export declare const MODE_FRAMES: Record<ModeKey, ModeFrame>;
export declare const STATE_TO_MODE: Record<OrbState, ModeKey>;
export declare function resolvePreset(state: OrbState, size: OrbSize): Resolved;
