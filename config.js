// Shared tunable constants for Jungle Rush.
export const LANE_X = [-2.4, 0, 2.4];
export const LANE_COUNT = LANE_X.length;

export const SEGMENT_LENGTH = 40;
export const VISIBLE_SEGMENTS = 7;     // segments kept alive ahead/behind the player
export const GROUND_WIDTH = 16;        // total width of a ground tile (grass + path)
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

export const STORAGE_KEY = 'jungleRush.save.v1';
