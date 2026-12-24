/** The most Orbit may ever spend on AI, in millionths of a US dollar: $1. */
export const SPENDING_LIMIT_MICROS = 1_000_000;

/** Turns text into a list of 1,536 numbers. Costs $0.02 per million tokens. */
export const EMBEDDING = { model: "text-embedding-3-small", size: 1536, microsPerToken: 0.02 };

/** The most pieces Orbit saves from one file. */
export const MAX_PIECES = 500;
