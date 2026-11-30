// Shared tunable constants for Jungle Rush.
export const LANE_X = [-2.4, 0, 2.4];
export const LANE_COUNT = LANE_X.length;

export const SEGMENT_LENGTH = 40;
export const VISIBLE_SEGMENTS = 7;     // segments kept alive ahead/behind the player
export const GROUND_WIDTH = 40;        // total width of a ground tile (grass + path) — wide so the jungle reads as dense out to the horizon instead of stopping abruptly at a visible edge
export const PATH_WIDTH = 7.5;         // width of the running path itself

export const BASE_SPEED = 9.0;         // units/sec forward speed at game start
export const MAX_SPEED = 22.0;
export const SPEED_RAMP = 0.045;       // speed gained per second survived

export const LANE_SWITCH_TIME = 0.16;  // seconds to tween between lanes

export const JUMP_DURATION = 0.72;     // seconds for a full jump arc
export const JUMP_HEIGHT = 2.1;

export const SLIDE_DURATION = 0.62;    // seconds spent sliding

export const PLAYER_Z = 0;             // player's fixed world-space Z (world moves instead)

export const FOG_COLOR = 0x9fd1b0;
export const SKY_TOP = 0xbfe9c9;
export const SKY_BOTTOM = 0x3c7a4a;

export const STORAGE_KEY = 'jungleRush.save.v2';

// Levels: each is a distinct difficulty/goal preset. Reaching targetDistance wins the level.
export const LEVELS = [
  {
    id: 0, name: 'Trailhead', subtitle: 'Easy jungle path',
    targetDistance: 300, baseSpeed: 7.5, maxSpeed: 14, speedRamp: 0.03, obstacleDensity: 0.75,
  },
  {
    id: 1, name: 'Deep Thicket', subtitle: 'More obstacles',
    targetDistance: 500, baseSpeed: 9, maxSpeed: 17, speedRamp: 0.04, obstacleDensity: 1.0,
  },
  {
    id: 2, name: 'River Crossing', subtitle: 'Faster pace',
    targetDistance: 750, baseSpeed: 10.5, maxSpeed: 19.5, speedRamp: 0.05, obstacleDensity: 1.1,
  },
  {
    id: 3, name: "Ruins Run", subtitle: 'Dense hazards',
    targetDistance: 1000, baseSpeed: 11.5, maxSpeed: 21.5, speedRamp: 0.055, obstacleDensity: 1.25,
  },
  {
    id: 4, name: 'Jungle Gauntlet', subtitle: 'Endless, max difficulty',
    targetDistance: Infinity, baseSpeed: 12.5, maxSpeed: 23, speedRamp: 0.06, obstacleDensity: 1.4,
  },
];
