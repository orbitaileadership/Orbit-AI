/** Turns text into a list of 1,536 numbers. Costs $0.02 per million tokens. */
export const EMBEDDING = { model: "text-embedding-3-small", size: 1536 };

/** The most pieces Orbit saves from one file. */
export const MAX_PIECES = 500;

/** How many pieces a search finds to use for the student's prompt, and the longest question it accepts, in characters (since OpenAI charges by length of a prompt). */
export const TOP_PIECES = 5;
export const MAX_QUESTION = 1000;
