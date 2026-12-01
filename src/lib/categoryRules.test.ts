import { describe, it, expect } from 'vitest'
import {
  MAX_CATEGORY_NAME_LENGTH,
  addCategory,
  countCategoryUse,
  deleteCategory,
  renameCategory,
  setCategoryBucket,
  validateCategoryName,
} from './categoryRules'
import type { CategoryChange, CategoryDeletion } from './categoryRules'
import type { Bucket, Category, Transaction } from './types'

const buckets: Bucket[] = [
  { id: 'necessities', name: 'Necessities', sortOrder: 1 },
  { id: 'personal', name: 'Personal', sortOrder: 2 },
  { id: 'old', name: 'Old', sortOrder: 3, archivedAt: '2026-11-01T08:00:00Z' },
]

const categories: Category[] = [
  { id: 'rent', name: 'Rent', bucketId: 'necessities' },
  { id: 'dining', name: 'Dining out', bucketId: 'personal' },
  { id: 'other', name: 'Other', bucketId: null },
]

function ok(result: CategoryChange): Category[] {
  if ('error' in result) throw new Error(`expected success, got: ${result.error.code}`)
  return result.categories
}

/** Returns the error code, so tests read as `expect(fail(...)).toBe('NAME_TAKEN')`. */
function fail(result: CategoryChange): string {
  if ('categories' in result) throw new Error('expected an error')
  return result.error.code
}

describe('validateCategoryName', () => {
  it('accepts a normal name, even with spaces around it', () => {
    expect(validateCategoryName('  Gym  ', categories)).toBeNull()
  })

  it('rejects empty and whitespace-only names', () => {
    expect(validateCategoryName('', categories)).toEqual({ code: 'NAME_EMPTY' })
    expect(validateCategoryName('   ', categories)).toEqual({ code: 'NAME_EMPTY' })
  })

  it('allows exactly the max length and rejects one more', () => {
    expect(validateCategoryName('a'.repeat(MAX_CATEGORY_NAME_LENGTH), categories)).toBeNull()
    expect(validateCategoryName('a'.repeat(MAX_CATEGORY_NAME_LENGTH + 1), categories)).toEqual({
      code: 'NAME_TOO_LONG',
    })
  })

  it('counts length after trimming', () => {
    expect(
      validateCategoryName(`  ${'a'.repeat(MAX_CATEGORY_NAME_LENGTH)}  `, categories),
    ).toBeNull()
  })

  it('rejects a duplicate, ignoring case and padding', () => {
    expect(validateCategoryName('rent', categories)).toEqual({ code: 'NAME_TAKEN' })
    expect(validateCategoryName('  DINING OUT ', categories)).toEqual({ code: 'NAME_TAKEN' })
  })

  it('lets a category keep or re-case its own name when ignoreId is given', () => {
    expect(validateCategoryName('RENT', categories, 'rent')).toBeNull()
  })

  it('still rejects renaming to another category name', () => {
    expect(validateCategoryName('Other', categories, 'rent')).toEqual({ code: 'NAME_TAKEN' })
  })
})

describe('addCategory', () => {
  it('adds at the end with the trimmed name and the chosen bucket', () => {
    const list = ok(addCategory(categories, buckets, '  Gym  ', 'personal', 'g1'))
    expect(list).toHaveLength(4)
    expect(list[3]).toEqual({ id: 'g1', name: 'Gym', bucketId: 'personal' })
  })

  it('allows a category with no bucket', () => {
    const list = ok(addCategory(categories, buckets, 'Gifts', null, 'g1'))
    expect(list[3]?.bucketId).toBeNull()
  })

  it('rejects an empty or duplicate name', () => {
    expect(fail(addCategory(categories, buckets, '   ', null, 'x'))).toBe('NAME_EMPTY')
    expect(fail(addCategory(categories, buckets, 'rent', null, 'x'))).toBe('NAME_TAKEN')
  })

  it('rejects a bucket that does not exist', () => {
    expect(fail(addCategory(categories, buckets, 'Gym', 'nope', 'x'))).toBe('BUCKET_NOT_FOUND')
  })

  it('rejects an archived bucket', () => {
    expect(fail(addCategory(categories, buckets, 'Gym', 'old', 'x'))).toBe('BUCKET_ARCHIVED')
  })

  it('reports a bad name before a bad bucket', () => {
    expect(fail(addCategory(categories, buckets, '', 'nope', 'x'))).toBe('NAME_EMPTY')
  })

  it('does not change the list it was given', () => {
    addCategory(categories, buckets, 'Gym', 'personal', 'g1')
    expect(categories).toHaveLength(3)
  })
})

describe('renameCategory', () => {
  it('renames and trims, leaving the bucket alone', () => {
    const list = ok(renameCategory(categories, 'dining', '  Restaurants  '))
    expect(list.find((c) => c.id === 'dining')).toEqual({
      id: 'dining',
      name: 'Restaurants',
      bucketId: 'personal',
    })
  })

  it('allows changing only the case of its own name', () => {
    const list = ok(renameCategory(categories, 'rent', 'RENT'))
    expect(list.find((c) => c.id === 'rent')?.name).toBe('RENT')
  })

  it('rejects the name of another category', () => {
    expect(fail(renameCategory(categories, 'rent', 'other'))).toBe('NAME_TAKEN')
  })

  it('rejects an unknown id', () => {
    expect(fail(renameCategory(categories, 'nope', 'X'))).toBe('NOT_FOUND')
  })
})

describe('setCategoryBucket', () => {
  it('moves the category to another bucket and leaves the others alone', () => {
    const list = ok(setCategoryBucket(categories, buckets, 'rent', 'personal'))
    expect(list.map((c) => c.bucketId)).toEqual(['personal', 'personal', null])
  })

  it('can remove the bucket', () => {
    const list = ok(setCategoryBucket(categories, buckets, 'rent', null))
    expect(list.find((c) => c.id === 'rent')?.bucketId).toBeNull()
  })

  it('rejects an unknown category', () => {
    expect(fail(setCategoryBucket(categories, buckets, 'nope', 'personal'))).toBe('NOT_FOUND')
  })

  it('rejects an unknown or archived bucket', () => {
    expect(fail(setCategoryBucket(categories, buckets, 'rent', 'nope'))).toBe('BUCKET_NOT_FOUND')
    expect(fail(setCategoryBucket(categories, buckets, 'rent', 'old'))).toBe('BUCKET_ARCHIVED')
  })

  it('does not change the list it was given', () => {
    setCategoryBucket(categories, buckets, 'rent', 'personal')
    expect(categories[0]?.bucketId).toBe('necessities')
  })
})

function tx(id: string, categoryId: string, bucketId: string | null): Transaction {
  return {
    id,
    periodId: '2026-11',
    amountCents: 10_00,
    categoryId,
    bucketId,
    occurredAt: '2026-11-05',
    createdAt: '2026-11-05T09:00:00Z',
  }
}

const transactions: Transaction[] = [
  tx('t1', 'rent', 'necessities'),
  tx('t2', 'rent', 'necessities'),
  tx('t3', 'dining', 'personal'),
]

function deleted(result: CategoryDeletion) {
  if ('error' in result) throw new Error(`expected success, got: ${result.error.code}`)
  return result
}

function failDelete(result: CategoryDeletion): string {
  if (!('error' in result)) throw new Error('expected an error')
  return result.error.code
}

describe('countCategoryUse', () => {
  it('counts the expenses that use a category', () => {
    expect(countCategoryUse(transactions, 'rent')).toBe(2)
    expect(countCategoryUse(transactions, 'dining')).toBe(1)
  })

  it('is zero for a category nothing uses', () => {
    expect(countCategoryUse(transactions, 'other')).toBe(0)
  })
})

describe('deleteCategory', () => {
  it('removes a category that no expense uses and leaves the expenses alone', () => {
    const result = deleted(deleteCategory(categories, transactions, 'other', null))
    expect(result.categories.map((c) => c.id)).toEqual(['rent', 'dining'])
    expect(result.transactions).toEqual(transactions)
  })

  it('rejects an unknown category', () => {
    expect(failDelete(deleteCategory(categories, transactions, 'nope', null))).toBe('NOT_FOUND')
  })

  it('refuses to delete the last category', () => {
    const only = [categories[0]!]
    expect(failDelete(deleteCategory(only, [], 'rent', null))).toBe('LAST_CATEGORY')
  })

  it('reports the last category even when expenses use it', () => {
    const only = [categories[0]!]
    expect(failDelete(deleteCategory(only, transactions, 'rent', 'dining'))).toBe('LAST_CATEGORY')
  })

  it('asks where to move the expenses when some use the category', () => {
    expect(failDelete(deleteCategory(categories, transactions, 'rent', null))).toBe('IN_USE')
  })

  it('moves the expenses to the chosen category and keeps the bucket they were saved with', () => {
    const result = deleted(deleteCategory(categories, transactions, 'rent', 'dining'))
    expect(result.categories.map((c) => c.id)).toEqual(['dining', 'other'])
    const moved = result.transactions.filter((t) => t.id === 't1' || t.id === 't2')
    expect(moved.map((t) => t.categoryId)).toEqual(['dining', 'dining'])
    expect(moved.map((t) => t.bucketId)).toEqual(['necessities', 'necessities'])
  })

  it('leaves expenses of other categories untouched', () => {
    const result = deleted(deleteCategory(categories, transactions, 'rent', 'dining'))
    expect(result.transactions.find((t) => t.id === 't3')).toEqual(transactions[2])
  })

  it('refuses to move the expenses into the category being deleted', () => {
    expect(failDelete(deleteCategory(categories, transactions, 'rent', 'rent'))).toBe(
      'SAME_CATEGORY',
    )
  })

  it('refuses a move target that does not exist', () => {
    expect(failDelete(deleteCategory(categories, transactions, 'rent', 'nope'))).toBe(
      'TARGET_NOT_FOUND',
    )
  })

  it('ignores the move target when nothing needs moving', () => {
    const result = deleted(deleteCategory(categories, transactions, 'other', 'nope'))
    expect(result.categories.map((c) => c.id)).toEqual(['rent', 'dining'])
  })

  it('does not change the lists it was given', () => {
    deleteCategory(categories, transactions, 'rent', 'dining')
    expect(categories).toHaveLength(3)
    expect(transactions[0]?.categoryId).toBe('rent')
  })
})