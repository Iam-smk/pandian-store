import type { ProductSearchItem } from '@/types/database';

export function normalizeSearchText(input: string): string {
  return (input ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes common Tanglish spelling variations so queries like:
 * - "thakali", "thakkali", "thakkalli" -> "takali"
 * - "vengayam", "venkayam" -> "venkayam"
 * - "seeragam", "jeeragam" -> "seragam" / "jeragam"
 * match reliably even with small spelling differences.
 */
export function normalizeTanglishPhonetic(input: string): string {
  return normalizeSearchText(input)
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/ph/g, 'p')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/zh/g, 'l')
    .replace(/([a-z])\1+/g, '$1')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

function tokenFuzzyScore(candidate: string, query: string): number {
  if (!candidate || !query) return 0;
  if (candidate === query) return 100;
  if (candidate.startsWith(query)) return 88;
  if (candidate.includes(query)) return 72;

  const words = candidate.split(' ');
  let best = 0;
  for (const w of words) {
    if (w === query) return 96;
    if (w.startsWith(query)) best = Math.max(best, 84);
    const maxLen = Math.max(w.length, query.length);
    if (maxLen >= 4) {
      const dist = levenshtein(w, query);
      const ratio = 1 - dist / maxLen;
      if (ratio >= 0.68) {
        best = Math.max(best, Math.round(ratio * 70));
      }
    }
  }
  return best;
}

export function scoreProductMatch(product: ProductSearchItem, rawQuery: string): number {
  const trimmed = rawQuery.trim();
  if (!trimmed) return product.is_featured ? 10 : 1;

  if (product.barcode && product.barcode.toLowerCase() === trimmed.toLowerCase()) return 130;
  if (product.sku && product.sku.toLowerCase() === trimmed.toLowerCase()) return 125;

  const normQ = normalizeSearchText(trimmed);
  const phonQ = normalizeTanglishPhonetic(trimmed);

  let best = Math.max(
    tokenFuzzyScore(normalizeSearchText(product.name_en), normQ),
    tokenFuzzyScore(normalizeSearchText(product.name_ta), normQ),
    tokenFuzzyScore(normalizeTanglishPhonetic(product.name_en), phonQ),
    tokenFuzzyScore(normalizeSearchText(product.category_name_en), normQ) * 0.5
  );

  for (const alias of product.aliases ?? []) {
    const aliasScore = Math.max(
      tokenFuzzyScore(normalizeSearchText(alias), normQ),
      tokenFuzzyScore(normalizeTanglishPhonetic(alias), phonQ)
    );
    best = Math.max(best, aliasScore);
  }

  return best;
}

export function filterAndRankProducts(
  products: ProductSearchItem[],
  rawQuery: string,
  categoryId?: string | null
): ProductSearchItem[] {
  const filteredByCategory = categoryId
    ? products.filter((p) => p.category_id === categoryId)
    : products;

  if (!rawQuery.trim()) {
    return [...filteredByCategory].sort(
      (a, b) => Number(b.is_featured) - Number(a.is_featured) || a.name_en.localeCompare(b.name_en)
    );
  }

  return filteredByCategory
    .map((p) => ({ product: p, score: scoreProductMatch(p, rawQuery) }))
    .filter((entry) => entry.score >= 42)
    .sort((a, b) => b.score - a.score || a.product.name_en.localeCompare(b.product.name_en))
    .map((entry) => ({ ...entry.product, relevance_score: entry.score }));
}
