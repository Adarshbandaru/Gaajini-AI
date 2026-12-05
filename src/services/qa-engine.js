/**
 * Gaajini Light-Speed Q&A Engine
 * - Instant (<5ms) fuzzy matching against pre-trained / pre-baked interview Q&As
 * - Top-K relevant context selection for tiny, low-latency LLM prompts
 */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'can', 'to', 'of', 'in', 'for', 'on', 'with',
  'at', 'by', 'from', 'as', 'into', 'like', 'through', 'after', 'over',
  'between', 'out', 'against', 'during', 'without', 'before', 'under',
  'around', 'among', 'me', 'my', 'you', 'your', 'we', 'our', 'they',
  'their', 'it', 'its', 'this', 'that', 'these', 'those', 'and', 'or',
  'but', 'if', 'so', 'please', 'tell', 'explain', 'describe', 'about',
  'how', 'what', 'when', 'where', 'why', 'which', 'who',
  'hello', 'hi', 'hey', 'input', 'output', 'example', 'approach', 'simple'
]);

export function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s+#]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function computeSimilarity(queryText, targetText) {
  const qNorm = (queryText || '').toLowerCase().trim().replace(/[^\w\s]/g, '');
  const tNorm = (targetText || '').toLowerCase().trim().replace(/[^\w\s]/g, '');
  if (!qNorm || !tNorm) return 0;
  if (qNorm === tNorm) return 1.0;
  if (qNorm.includes(tNorm) || tNorm.includes(qNorm)) {
    const minLen = Math.min(qNorm.length, tNorm.length);
    const maxLen = Math.max(qNorm.length, tNorm.length);
    if (minLen / maxLen >= 0.72) return 0.95;
  }

  const qTokens = tokenize(queryText);
  const tTokens = tokenize(targetText);
  if (qTokens.length === 0 || tTokens.length === 0) return 0;

  const qSet = new Set(qTokens);
  const tSet = new Set(tTokens);
  let intersection = 0;
  for (const tok of qSet) {
    if (tSet.has(tok)) intersection++;
  }

  // Require at least 2 overlapping meaningful tokens for partial fuzzy match
  if (intersection < 2 && !(qSet.size === 1 && tSet.size === 1 && intersection === 1)) {
    return 0;
  }

  const union = new Set([...qSet, ...tSet]).size;
  const jaccard = union > 0 ? intersection / union : 0;
  if (jaccard < 0.35) return 0;
  const recall = intersection / Math.min(qSet.size, tSet.size);

  return jaccard * 0.6 + recall * 0.4;
}

/**
 * Finds a pre-baked answer in <5ms if the spoken question closely matches
 * a trained Q&A item.
 */
export function matchTrainedAnswer(question, qaBank = [], threshold = 0.66) {
  if (!question || !Array.isArray(qaBank) || qaBank.length === 0) return null;

  let bestMatch = null;
  let bestScore = 0;

  for (const item of qaBank) {
    if (!item || !item.question || !item.answer || !item.answer.trim()) continue;
    const score = computeSimilarity(question, item.question);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  if (bestMatch && bestScore >= threshold) {
    return {
      ...bestMatch,
      score: bestScore
    };
  }
  return null;
}

/**
 * Selects only the top-K most relevant Q&A pairs for few-shot conditioning
 * so LLM prompts stay tiny and Time-To-First-Token stays fast.
 */
export function selectTopContext(question, qaBank = [], maxExamples = 3) {
  if (!Array.isArray(qaBank) || qaBank.length === 0) return [];

  const scored = qaBank
    .filter((item) => item && item.question && item.answer && item.answer.trim())
    .map((item) => ({
      question: item.question,
      answer: item.answer,
      score: computeSimilarity(question, `${item.question} ${item.answer}`)
    }))
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, maxExamples);
}
