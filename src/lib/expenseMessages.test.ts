import { describe, it, expect } from 'vitest'
import type { ExpenseErrorCode } from './expenses'
import { expenseErrorMessage } from './expenseMessages'

const allCodes: ExpenseErrorCode[] = [
  'BAD_AMOUNT',
  'BAD_DATE',
  'CATEGORY_NOT_FOUND',
  'BUCKET_ARCHIVED',
  'NO_SHARE_OR_BALANCE',
  'NOT_FOUND',
  'ALREADY_EXISTS',
]

describe('expenseErrorMessage', () => {
  it('gives every code a non-empty message', () => {
    for (const code of allCodes) {
      expect(expenseErrorMessage({ code }).trim()).not.toBe('')
    }
  })

  it('names the bucket and points to the split screen when it has no share or money', () => {
    const message = expenseErrorMessage(
      { code: 'NO_SHARE_OR_BALANCE' },
      { bucketName: 'Savings' },
    )
    expect(message).toContain('Savings')
    expect(message).toMatch(/split/i)
  })

  it('names the bucket when it is archived', () => {
    const message = expenseErrorMessage({ code: 'BUCKET_ARCHIVED' }, { bucketName: 'Holiday' })
    expect(message).toContain('Holiday')
    expect(message).toMatch(/archived/i)
  })

  it('still reads well when the bucket name is not given', () => {
    expect(expenseErrorMessage({ code: 'NO_SHARE_OR_BALANCE' })).toMatch(/split/i)
    expect(expenseErrorMessage({ code: 'BUCKET_ARCHIVED' })).toMatch(/archived/i)
  })
})