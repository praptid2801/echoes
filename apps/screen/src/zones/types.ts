import type { ZoneOptics } from '../diorama/zone';

/** A point on the painting, in its own pixels. */
export type Px = [number, number];

/**
 * How one painting becomes a playable zone. Everything is authored in the painting's
 * pixels, so it lines up with the art exactly; the screen lifts it into 3D with the
 * painting's depth.
 */
export interface ZoneDef {
  id: string;
  name: string;
  optics: ZoneOptics;
  /** where each place of @echoes/world stands in this painting */
  places: Record<string, Px>;
  /** exits to places in other zones, at the edge of the painting */
  exits: Record<string, Px>;
  /**
   * Walkable routes along the painted paths. Each joins two place ids (or exit ids,
   * written "exit:<place id>") and is one step in the rules.
   */
  routes: { a: string; b: string; via: Px[] }[];
  /** animated regions (polygons in pixels) */
  water: Px[][];
  falls: Px[][];
  sway: Px[][];
  /** where the light comes from (god rays), and glowing crystals */
  sun?: Px;
  crystals: (Px | [number, number, number])[]; // optional third value: glow size multiplier
  /** per-painting strength of the live effects (default 1); flow = water drift in uv per second-ish */
  look?: {
    glint?: number;
    rays?: number;
    rayColour?: string;
    flow?: [number, number];
    glow?: string;
    /** underwater: dancing light on every surface (0–1) */
    caustics?: number;
    /** underwater: motes become bubbles that rise */
    bubbles?: boolean;
  };
  /** the deepest shadow colour of the painting, shown behind any gap */
  shade: string;
  /** warm/cool tint for motes and rim light */
  moteColor: string;
  /** how far the follow camera may drift from the painter's viewpoint for parallax, metres (keep tiny) */
  cameraCone: { x: number; y: number; forward: number };
  /** height of a Drifter, metres */
  drifterHeight: number;
}
