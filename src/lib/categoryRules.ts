import type { Bucket, Category, Transaction } from './types'

export const MAX_CATEGORY_NAME_LENGTH = 30

/** Why a category change was refused. Same shape as the other lib errors ({ code }). */
export type CategoryErrorCode =
  | 'NAME_EMPTY'
  | 'NAME_TOO_LONG'
  | 'NAME_TAKEN'
  | 'NOT_FOUND'
  | 'BUCKET_NOT_FOUND'
  | 'BUCKET_ARCHIVED'
  | 'IN_USE' // expenses use it, so they must be moved to another category first
  | 'TARGET_NOT_FOUND'
  | 'SAME_CATEGORY'
  | 'LAST_CATEGORY'

export type CategoryError = { code: CategoryErrorCode }

export type CategoryChange = { categories: Category[] } | { error: CategoryError }

/** Returns an error, or null when the name is fine.
 *  The store should save the trimmed name, not the raw input.
 *  Pass ignoreId when renaming so a category doesn't clash with itself. */
export function validateCategoryName(
  name: string,
  categories: Category[],
  ignoreId?: string,
): CategoryError | null {
  const trimmed = name.trim()
  if (trimmed === '') return { code: 'NAME_EMPTY' }
  if (trimmed.length > MAX_CATEGORY_NAME_LENGTH) return { code: 'NAME_TOO_LONG' }
  const wanted = trimmed.toLowerCase()
  const clash = categories.some(
    (c) => c.id !== ignoreId && c.name.trim().toLowerCase() === wanted,
  )
  return clash ? { code: 'NAME_TAKEN' } : null
}

/** A category can point at an active bucket, or at none (null = unallocated). */
function checkBucket(buckets: Bucket[], bucketId: string | null): CategoryError | null {
  if (bucketId === null) return null
  const bucket = buckets.find((b) => b.id === bucketId)
  if (!bucket) return { code: 'BUCKET_NOT_FOUND' }
  if (bucket.archivedAt) return { code: 'BUCKET_ARCHIVED' }
  return null
}

export function addCategory(
  categories: Category[],
  buckets: Bucket[],
  name: string,
  bucketId: string | null,
  id: string,
): CategoryChange {
  const nameError = validateCategoryName(name, categories)
  if (nameError) return { error: nameError }
  const bucketError = checkBucket(buckets, bucketId)
  if (bucketError) return { error: bucketError }
  return { categories: [...categories, { id, name: name.trim(), bucketId }] }
}

export function renameCategory(
  categories: Category[],
  id: string,
  name: string,
): CategoryChange {
  if (!categories.some((c) => c.id === id)) return { error: { code: 'NOT_FOUND' } }
  const error = validateCategoryName(name, categories, id)
  if (error) return { error }
  return {
    categories: categories.map((c) => (c.id === id ? { ...c, name: name.trim() } : c)),
  }
}

/** Points a category at another bucket (or none). Only expenses logged from now on use it:
 *  existing expenses keep the bucket they were saved with. */
export function setCategoryBucket(
  categories: Category[],
  buckets: Bucket[],
  id: string,
  bucketId: string | null,
): CategoryChange {
  if (!categories.some((c) => c.id === id)) return { error: { code: 'NOT_FOUND' } }
  const error = checkBucket(buckets, bucketId)
  if (error) return { error }
  return {
    categories: categories.map((c) => (c.id === id ? { ...c, bucketId } : c)),
  }
}

export type CategoryDeletion =
  | { categories: Category[]; transactions: Transaction[] }
  | { error: CategoryError }

/** How many expenses use a category. */
export function countCategoryUse(transactions: Transaction[], id: string): number {
  return transactions.filter((t) => t.categoryId === id).length
}

/** Deletes a category. If expenses use it, they must be moved to moveToId first:
 *  they get the new category but keep the bucket they were saved with, so no bucket
 *  total changes. If nothing uses it, moveToId is ignored. */
export function deleteCategory(
  categories: Category[],
  transactions: Transaction[],
  id: string,
  moveToId: string | null,
): CategoryDeletion {
  if (!categories.some((c) => c.id === id)) return { error: { code: 'NOT_FOUND' } }
  // Checked before anything else: with no categories left, no expense could be logged.
  if (categories.length === 1) return { error: { code: 'LAST_CATEGORY' } }

  const remaining = categories.filter((c) => c.id !== id)

  if (countCategoryUse(transactions, id) === 0) {
    return { categories: remaining, transactions }
  }

  if (moveToId === null) return { error: { code: 'IN_USE' } }
  if (moveToId === id) return { error: { code: 'SAME_CATEGORY' } }
  if (!remaining.some((c) => c.id === moveToId)) return { error: { code: 'TARGET_NOT_FOUND' } }

  return {
    categories: remaining,
    transactions: transactions.map((t) =>
      t.categoryId === id ? { ...t, categoryId: moveToId } : t,
    ),
  }
}