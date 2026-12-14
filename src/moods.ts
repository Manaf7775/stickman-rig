/**
 * Facial expressions. A mood is a mouth shape plus brow angles, a brow lift
 * and an eye size; the animator crossfades between them.
 */

export const MOUTHS = ["smile", "open", "flat", "frown"] as const;
export type Mouth = (typeof MOUTHS)[number];

export interface Mood {
  readonly mouth: Mouth;
  /** brow rotations in degrees: negative left / positive right = worried, the reverse = angry */
  readonly browLeft: number;
  readonly browRight: number;
  /** vertical brow offset in rig units, negative = raised */
  readonly browLift: number;
  readonly eyeScale: number;
  /** size of the open mouth, 1 = default */
  readonly mouthScale: number;
}

export const MOODS = {
  calm: { mouth: "smile", browLeft: 0, browRight: 0, browLift: 0, eyeScale: 1, mouthScale: 1 },
  neutral: { mouth: "flat", browLeft: 0, browRight: 0, browLift: 0, eyeScale: 1, mouthScale: 1 },
  sad: { mouth: "frown", browLeft: -22, browRight: 22, browLift: -2, eyeScale: 0.85, mouthScale: 1 },
  worried: { mouth: "flat", browLeft: -16, browRight: 16, browLift: -3, eyeScale: 1, mouthScale: 1 },
  scared: { mouth: "open", browLeft: -18, browRight: 18, browLift: -6, eyeScale: 1.3, mouthScale: 0.9 },
  terrified: { mouth: "open", browLeft: -26, browRight: 26, browLift: -9, eyeScale: 1.5, mouthScale: 1.25 },
  surprised: { mouth: "open", browLeft: 0, browRight: 0, browLift: -9, eyeScale: 1.4, mouthScale: 1 },
  determined: { mouth: "flat", browLeft: 20, browRight: -20, browLift: 3, eyeScale: 0.92, mouthScale: 1 },
  strain: { mouth: "frown", browLeft: 24, browRight: -24, browLift: 4, eyeScale: 0.55, mouthScale: 1 },
  hope: { mouth: "smile", browLeft: -12, browRight: 12, browLift: -3, eyeScale: 1.05, mouthScale: 1 },
  tender: { mouth: "smile", browLeft: -18, browRight: 18, browLift: -3, eyeScale: 0.95, mouthScale: 1 },
} as const satisfies Record<string, Mood>;

export type MoodName = keyof typeof MOODS;

export function getMood(name: string): Mood {
  if (!Object.hasOwn(MOODS, name)) throw new Error(`Unknown mood "${name}"`);
  return MOODS[name as MoodName];
}
