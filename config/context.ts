// Economic input budget, independent of provider windows. All estimates include system/files/tools.
export const CONTEXT = {
  ordinaryInputTokens: 8_000,
  complexInputTokens: 16_000,
  maximumInputTokens: 48_000, // combined request; model capacity and monetary budgets still apply
  maximumMessageChars: 144_000, // permits large pasted prompts; full input is checked separately
  toolInputTokens: 10_000, // shared evidence allowance; shrinks automatically for larger prompts
  toolSafetyTokens: 256,
  recentExchanges: 5,
  summaryTokens: 1_500,
  retrievalTokens: 1_200,
  materialTokens: 2_000,
  largeTaskMaterialTokens: 12_000,
  summaryBatchChars: 16_000,
  summaryMaxPasses: 1,
};
/**
 * Rows per read when a chat's saved messages are read in full (lib/chat/history-pages.ts). The database returns at most
 * 1,000 rows per request (supabase/config.toml max_rows), so this must stay at or below 1,000.
 */
export const HISTORY_PAGE_ROWS = 1_000;
/** A chat's name: the server keeps this many characters, and both rename boxes stop here too. */
export const CHAT_TITLE_MAX_CHARS = 120;
export const SEMANTIC_MEMORY = {
  model: "text-embedding-3-small", dimensions: 1536, inputPrice: 0.02,
  indexBatch: 8, sourceChars: 1_800, limit: 4, minSimilarity: 0.35,
};
