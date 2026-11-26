export const CHUNK_X = 16;
export const CHUNK_Z = 16;
export const CHUNK_Y = 64;

export const CHUNK_AREA = CHUNK_X * CHUNK_Z;
export const CHUNK_VOLUME = CHUNK_AREA * CHUNK_Y;

export const NOISE_BASE_HEIGHT = 24;
export const NOISE_AMPLITUDE = 14;
export const MIN_TERRAIN_HEIGHT = 12;
export const MAX_TERRAIN_HEIGHT = 44;
export const SAND_LEVEL = 20;
export const WATER_LEVEL = 18;

export const RENDER_DISTANCE = 6;
export const GENERATE_DISTANCE = 7;
export const UNLOAD_DISTANCE = 8;

export const MAX_RAY_DISTANCE = 6;

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE_HEIGHT = 1.62;

export const WALK_SPEED = 4.3;
export const SPRINT_SPEED = 5.6;
export const FLY_SPEED = 10;
export const GRAVITY = 28;
export const JUMP_SPEED = 8.4;

export const SWIM_SPEED = 2.6;
export const SWIM_SPRINT_SPEED = 3.4;
export const SWIM_UP_SPEED = 4.2;
export const WATER_GRAVITY = 6;
export const MAX_SINK_SPEED = 3;

/** 一昼夜的真实秒数；0.25=日出、0.5=正午、0.75=日落、0=午夜。 */
export const DAY_LENGTH_SECONDS = 600;
export const DEFAULT_WORLD_TIME = 0.35;

export const MAX_DELTA = 0.05;
