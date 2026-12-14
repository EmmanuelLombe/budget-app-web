import { describe, it, expect } from 'vitest'
import {
  ALL,
  NO_FILTERS,
  UNALLOCATED,
  filterTransactions,
  groupByDay,
  hasFilters,
  sumCents,
} from './transactionList'
import type { TransactionFilters } from './transactionList'
import type { Category, Transaction } from './types'

const categories: Category[] = [
  { id: 'groceries', name: 'Groceries', bucketId: 'necessities' },
  { id: 'dining', name: 'Dining out', bucketId: 'personal' },
  { id: 'other', name: 'Other', bucketId: null },
]

function tx(
  id: string,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    periodId: '2026-11',
    amountCents: 10_00,
    categoryId: 'groceries',
    bucketId: 'necessities',
    occurredAt: '2026-11-05',
    createdAt: '2026-11-05T09:00:00Z',
    ...overrides,
  }
}

const list: Transaction[] = [
  tx('a', { note: 'Checkers' }),
  tx('b', { categoryId: 'dining', bucketId: 'personal', note: 'Sushi with Sam' }),
  tx('c', { categoryId: 'other', bucketId: null, note: 'Family contribution' }),
  tx('d', { categoryId: 'dining', bucketId: 'personal' }),
]

const ids = (l: Transaction[]) => l.map((t) => t.id)
const filters = (overrides: Partial<TransactionFilters>): TransactionFilters => ({
  ...NO_FILTERS,
  ...overrides,
})

describe('hasFilters', () => {
  it('is false for the default filters', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false)
  })

  it('is true when any filter is set', () => {
    expect(hasFilters(filters({ categoryId: 'dining' }))).toBe(true)
    expect(hasFilters(filters({ bucketId: UNALLOCATED }))).toBe(true)
    expect(hasFilters(filters({ text: 'sam' }))).toBe(true)
  })

  it('ignores search text that is only spaces', () => {
    expect(hasFilters(filters({ text: '   ' }))).toBe(false)
  })
})

describe('filterTransactions', () => {
  it('returns everything, in the same order, with no filters', () => {
    expect(ids(filterTransactions(list, categories, NO_FILTERS))).toEqual(['a', 'b', 'c', 'd'])
  })

  it('filters by category', () => {
    expect(ids(filterTransactions(list, categories, filters({ categoryId: 'dining' })))).toEqual([
      'b',
      'd',
    ])
  })

  it('filters by bucket', () => {
    expect(ids(filterTransactions(list, categories, filters({ bucketId: 'necessities' })))).toEqual(
      ['a'],
    )
  })

  it('filters for expenses with no bucket', () => {
    expect(ids(filterTransactions(list, categories, filters({ bucketId: UNALLOCATED })))).toEqual([
      'c',
    ])
  })

  it('searches notes, ignoring case and spaces around the text', () => {
    expect(ids(filterTransactions(list, categories, filters({ text: '  CHECK ' })))).toEqual(['a'])
  })

  it('searches category names too', () => {
    expect(ids(filterTransactions(list, categories, filters({ text: 'dining' })))).toEqual([
      'b',
      'd',
    ])
  })

  it('returns nothing when the search matches nothing', () => {
    expect(filterTransactions(list, categories, filters({ text: 'zzz' }))).toEqual([])
  })

  it('treats blank search text as no search', () => {
    expect(filterTransactions(list, categories, filters({ text: '   ' }))).toHaveLength(4)
  })

  it('applies every filter together', () => {
    const result = filterTransactions(
      list,
      categories,
      filters({ categoryId: 'dining', bucketId: 'personal', text: 'sushi' }),
    )
    expect(ids(result)).toEqual(['b'])
  })

  it('does not match a transaction with no note on the note text', () => {
    expect(ids(filterTransactions(list, categories, filters({ text: 'undefined' })))).toEqual([])
  })

  it('still finds a transaction whose category no longer exists, by its note', () => {
    const orphan = tx('x', { categoryId: 'gone', note: 'Mystery' })
    expect(ids(filterTransactions([orphan], categories, filters({ text: 'mystery' })))).toEqual([
      'x',
    ])
  })

  it('does not change the list it was given', () => {
    filterTransactions(list, categories, filters({ categoryId: 'dining' }))
    expect(ids(list)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('uses ALL as the empty filter value', () => {
    expect(NO_FILTERS.categoryId).toBe(ALL)
    expect(NO_FILTERS.bucketId).toBe(ALL)
  })
})

describe('groupByDay', () => {
  it('returns no groups for no transactions', () => {
    expect(groupByDay([])).toEqual([])
  })

  it('groups by date, newest day first', () => {
    const groups = groupByDay([
      tx('a', { occurredAt: '2026-11-03' }),
      tx('b', { occurredAt: '2026-11-05' }),
      tx('c', { occurredAt: '2026-11-03' }),
      tx('d', { occurredAt: '2026-11-04' }),
    ])
    expect(groups.map((g) => g.date)).toEqual(['2026-11-05', '2026-11-04', '2026-11-03'])
    expect(groups.map((g) => g.transactions.length)).toEqual([1, 1, 2])
  })

  it('puts the most recently logged first within a day', () => {
    const groups = groupByDay([
      tx('early', { createdAt: '2026-11-05T08:00:00Z' }),
      tx('late', { createdAt: '2026-11-05T18:00:00Z' }),
    ])
    expect(ids(groups[0]!.transactions)).toEqual(['late', 'early'])
  })

  it('totals each day', () => {
    const groups = groupByDay([
      tx('a', { occurredAt: '2026-11-03', amountCents: 12_50 }),
      tx('b', { occurredAt: '2026-11-03', amountCents: 7_50 }),
      tx('c', { occurredAt: '2026-11-04', amountCents: 100_00 }),
    ])
    expect(groups.map((g) => g.totalCents)).toEqual([100_00, 20_00])
  })

  it('does not change the list it was given', () => {
    const input = [tx('a', { occurredAt: '2026-11-03' }), tx('b', { occurredAt: '2026-11-05' })]
    groupByDay(input)
    expect(ids(input)).toEqual(['a', 'b'])
  })
})

describe('sumCents', () => {
  it('adds up the amounts', () => {
    expect(sumCents([tx('a', { amountCents: 12_50 }), tx('b', { amountCents: 7_50 })])).toBe(20_00)
  })

  it('is zero for no transactions', () => {
    expect(sumCents([])).toBe(0)
  })
})