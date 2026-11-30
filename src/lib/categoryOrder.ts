import type { Category, ISODateTime, Transaction } from './types'

/** When each category was last used, from the createdAt of its newest transaction.
 *  Transactions whose category is not in the list are ignored. */
function lastUseByCategory(
  categories: Category[],
  transactions: Transaction[],
): Map<string, ISODateTime> {
  const known = new Set(categories.map((c) => c.id))
  const lastUse = new Map<string, ISODateTime>()
  for (const t of transactions) {
    if (!known.has(t.categoryId)) continue
    const current = lastUse.get(t.categoryId)
    if (current === undefined || t.createdAt > current) lastUse.set(t.categoryId, t.createdAt)
  }
  return lastUse
}

/** Categories in the order a picker should show them: the most recently used first,
 *  then the ones never used, in their own order. */
export function orderCategories(
  categories: Category[],
  transactions: Transaction[],
): Category[] {
  const lastUse = lastUseByCategory(categories, transactions)
  const used = categories
    .filter((c) => lastUse.has(c.id))
    .sort((a, b) => {
      const x = lastUse.get(a.id)!
      const y = lastUse.get(b.id)!
      return x < y ? 1 : x > y ? -1 : 0 // newest first; ties keep the original order
    })
  const unused = categories.filter((c) => !lastUse.has(c.id))
  return [...used, ...unused]
}

/** The category used most recently, or null when none has been used yet. */
export function lastUsedCategoryId(
  categories: Category[],
  transactions: Transaction[],
): string | null {
  const lastUse = lastUseByCategory(categories, transactions)
  const first = orderCategories(categories, transactions)[0]
  return first && lastUse.has(first.id) ? first.id : null
}