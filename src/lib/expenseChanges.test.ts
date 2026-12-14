import { describe, it, expect } from 'vitest'
import { deleteTransaction, restoreTransaction } from './expenseChanges'
import type { TransactionsChange } from './expenseChanges'
import type { Transaction } from './types'

function tx(id: string, amountCents = 10_00): Transaction {
  return {
    id,
    periodId: '2026-11',
    amountCents,
    categoryId: 'fun',
    bucketId: 'personal',
    occurredAt: '2026-11-05',
    createdAt: `2026-11-05T09:00:0${id.length}Z`,
    note: `note ${id}`,
  }
}

const list = [tx('a'), tx('bb'), tx('ccc')]

function ok(result: TransactionsChange): Transaction[] {
  if ('error' in result) throw new Error(`expected success, got: ${result.error.code}`)
  return result.transactions
}

/** Returns the error code, so tests read as `expect(fail(...)).toBe('NOT_FOUND')`. */
function fail(result: TransactionsChange): string {
  if ('transactions' in result) throw new Error('expected an error')
  return result.error.code
}

describe('deleteTransaction', () => {
  it('removes that transaction and keeps the others as they were', () => {
    const result = ok(deleteTransaction(list, 'bb'))
    expect(result.map((t) => t.id)).toEqual(['a', 'ccc'])
    expect(result[0]).toBe(list[0])
    expect(result[1]).toBe(list[2])
  })

  it('rejects an unknown id', () => {
    expect(fail(deleteTransaction(list, 'nope'))).toBe('NOT_FOUND')
  })

  it('does not change the list it was given', () => {
    deleteTransaction(list, 'a')
    expect(list).toHaveLength(3)
  })
})

describe('restoreTransaction', () => {
  it('adds the transaction back exactly as it was, with its id and createdAt', () => {
    const removed = list[1]!
    const without = ok(deleteTransaction(list, 'bb'))
    const back = ok(restoreTransaction(without, removed))
    const restored = back.find((t) => t.id === 'bb')
    expect(restored).toEqual(removed)
    expect(restored?.createdAt).toBe(removed.createdAt)
  })

  it('brings back the same set of transactions after a delete and an undo', () => {
    const removed = list[0]!
    const back = ok(restoreTransaction(ok(deleteTransaction(list, 'a')), removed))
    expect([...back].map((t) => t.id).sort()).toEqual(['a', 'bb', 'ccc'])
  })

  it('refuses when a transaction with that id is already there', () => {
    expect(fail(restoreTransaction(list, list[0]!))).toBe('ALREADY_EXISTS')
  })

  it('does not change the list it was given', () => {
    const without = ok(deleteTransaction(list, 'a'))
    restoreTransaction(without, list[0]!)
    expect(without).toHaveLength(2)
  })
})