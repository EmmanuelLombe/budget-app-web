import { describe, it, expect } from 'vitest'
import { lastUsedCategoryId, orderCategories } from './categoryOrder'
import type { Category, Transaction } from './types'

const rent: Category = { id: 'rent', name: 'Rent', bucketId: 'necessities' }
const food: Category = { id: 'food', name: 'Food', bucketId: 'necessities' }
const fun: Category = { id: 'fun', name: 'Fun', bucketId: 'personal' }
const misc: Category = { id: 'misc', name: 'Misc', bucketId: null }
const categories = [rent, food, fun, misc]

function tx(id: string, categoryId: string, createdAt: string): Transaction {
  return {
    id,
    periodId: '2026-11',
    amountCents: 10_00,
    categoryId,
    bucketId: null,
    occurredAt: '2026-11-05',
    createdAt,
  }
}

const ids = (list: Category[]) => list.map((c) => c.id)

describe('orderCategories', () => {
  it('keeps the original order when nothing has been used', () => {
    expect(ids(orderCategories(categories, []))).toEqual(['rent', 'food', 'fun', 'misc'])
  })

  it('puts the most recently used category first, then the next most recent', () => {
    const transactions = [
      tx('a', 'rent', '2026-11-01T08:00:00Z'),
      tx('b', 'fun', '2026-11-03T08:00:00Z'),
      tx('c', 'food', '2026-11-02T08:00:00Z'),
    ]
    expect(ids(orderCategories(categories, transactions))).toEqual([
      'fun',
      'food',
      'rent',
      'misc',
    ])
  })

  it('ranks a category by its latest use, not its first', () => {
    const transactions = [
      tx('a', 'rent', '2026-11-01T08:00:00Z'),
      tx('b', 'fun', '2026-11-02T08:00:00Z'),
      tx('c', 'rent', '2026-11-04T08:00:00Z'),
    ]
    expect(ids(orderCategories(categories, transactions)).slice(0, 2)).toEqual([
      'rent',
      'fun',
    ])
  })

  it('keeps unused categories in their original order after the used ones', () => {
    const transactions = [tx('a', 'misc', '2026-11-01T08:00:00Z')]
    expect(ids(orderCategories(categories, transactions))).toEqual([
      'misc',
      'rent',
      'food',
      'fun',
    ])
  })

  it('ignores transactions whose category no longer exists', () => {
    const transactions = [tx('a', 'gone', '2026-11-09T08:00:00Z')]
    expect(ids(orderCategories(categories, transactions))).toEqual([
      'rent',
      'food',
      'fun',
      'misc',
    ])
  })

  it('does not change the lists it was given', () => {
    const transactions = [tx('a', 'fun', '2026-11-03T08:00:00Z')]
    orderCategories(categories, transactions)
    expect(ids(categories)).toEqual(['rent', 'food', 'fun', 'misc'])
  })
})

describe('lastUsedCategoryId', () => {
  it('returns the category of the most recent transaction', () => {
    const transactions = [
      tx('a', 'rent', '2026-11-01T08:00:00Z'),
      tx('b', 'fun', '2026-11-03T08:00:00Z'),
    ]
    expect(lastUsedCategoryId(categories, transactions)).toBe('fun')
  })

  it('returns null when nothing has been logged', () => {
    expect(lastUsedCategoryId(categories, [])).toBeNull()
  })

  it('returns null when every transaction points at a missing category', () => {
    expect(lastUsedCategoryId(categories, [tx('a', 'gone', '2026-11-01T08:00:00Z')])).toBeNull()
  })

  it('skips a missing category and uses the latest one that still exists', () => {
    const transactions = [
      tx('a', 'food', '2026-11-01T08:00:00Z'),
      tx('b', 'gone', '2026-11-05T08:00:00Z'),
    ]
    expect(lastUsedCategoryId(categories, transactions)).toBe('food')
  })
})
