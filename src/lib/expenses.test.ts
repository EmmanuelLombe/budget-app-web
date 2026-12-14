import { describe, it, expect } from 'vitest'
import { canLogExpense, editExpense, logExpense } from './expenses'
import type {
  ExpenseCheckInput,
  ExpenseContext,
  ExpenseInput,
  ExpenseResult,
} from './expenses'
import { periodForDate } from './periods'
import type { Bucket, Category, Income, SplitSnapshot, Transaction } from './types'

/* ------------------------------------------------------------------ */
/* canLogExpense: the rule on its own                                  */
/* ------------------------------------------------------------------ */

/** An ordinary active bucket with a share and money left. Override what each test cares about. */
function input(overrides: Partial<ExpenseCheckInput> = {}): ExpenseCheckInput {
  return {
    bucketId: 'personal',
    isArchived: false,
    shareBps: 2000,
    allocatedCents: 100_00,
    spentCents: 40_00,
    ...overrides,
  }
}

describe('canLogExpense: unallocated', () => {
  it('always allows an expense with no bucket', () => {
    expect(
      canLogExpense(
        input({ bucketId: null, shareBps: 0, allocatedCents: 0, spentCents: 0 }),
      ),
    ).toBeNull()
  })

  it('ignores the archived flag when there is no bucket', () => {
    expect(canLogExpense(input({ bucketId: null, isArchived: true }))).toBeNull()
  })
})

describe('canLogExpense: archived buckets', () => {
  it('blocks an archived bucket even when it has a share and money left', () => {
    expect(canLogExpense(input({ isArchived: true }))).toEqual({ code: 'BUCKET_ARCHIVED' })
  })

  it('reports archived before the missing share or balance', () => {
    const result = canLogExpense(
      input({ isArchived: true, shareBps: 0, allocatedCents: 0, spentCents: 0 }),
    )
    expect(result).toEqual({ code: 'BUCKET_ARCHIVED' })
  })
})

describe('canLogExpense: bucket with a share', () => {
  it('allows an expense when the bucket has a share and money left', () => {
    expect(canLogExpense(input())).toBeNull()
  })

  it('allows a share of 1 bps, the smallest possible', () => {
    expect(canLogExpense(input({ shareBps: 1 }))).toBeNull()
  })

  it('allows an expense before any income has arrived this period', () => {
    expect(canLogExpense(input({ allocatedCents: 0, spentCents: 0 }))).toBeNull()
  })

  it('allows overspending: a share means the bucket stays open', () => {
    expect(canLogExpense(input({ allocatedCents: 100_00, spentCents: 150_00 }))).toBeNull()
  })
})

describe('canLogExpense: bucket at 0%', () => {
  it('allows an expense while money allocated earlier is still unspent', () => {
    expect(
      canLogExpense(input({ shareBps: 0, allocatedCents: 100_00, spentCents: 40_00 })),
    ).toBeNull()
  })

  it('allows an expense with exactly one cent left', () => {
    expect(
      canLogExpense(input({ shareBps: 0, allocatedCents: 100_00, spentCents: 99_99 })),
    ).toBeNull()
  })

  it('blocks an expense once the money is exactly used up', () => {
    expect(
      canLogExpense(input({ shareBps: 0, allocatedCents: 100_00, spentCents: 100_00 })),
    ).toEqual({ code: 'NO_SHARE_OR_BALANCE' })
  })

  it('blocks an expense when the bucket is already overspent', () => {
    expect(
      canLogExpense(input({ shareBps: 0, allocatedCents: 100_00, spentCents: 120_00 })),
    ).toEqual({ code: 'NO_SHARE_OR_BALANCE' })
  })

  it('blocks an expense when nothing was ever allocated', () => {
    expect(
      canLogExpense(input({ shareBps: 0, allocatedCents: 0, spentCents: 0 })),
    ).toEqual({ code: 'NO_SHARE_OR_BALANCE' })
  })
})

/* ------------------------------------------------------------------ */
/* logExpense: gathers the numbers, applies the rule, builds the row   */
/* ------------------------------------------------------------------ */

const NOV = periodForDate('2026-11-10').id

const buckets: Bucket[] = [
  { id: 'necessities', name: 'Necessities', sortOrder: 1 },
  { id: 'personal', name: 'Personal', sortOrder: 2 },
  { id: 'savings', name: 'Savings', sortOrder: 3 },
  { id: 'holiday', name: 'Holiday', sortOrder: 4, archivedAt: '2026-11-05T08:00:00Z' },
]

const categories: Category[] = [
  { id: 'rent', name: 'Rent', bucketId: 'necessities' },
  { id: 'fun', name: 'Fun', bucketId: 'personal' },
  { id: 'rainy', name: 'Rainy day', bucketId: 'savings' },
  { id: 'trip', name: 'Trip', bucketId: 'holiday' },
  { id: 'misc', name: 'Misc', bucketId: null },
  { id: 'ghost', name: 'Ghost', bucketId: 'gone' },
]

/** From 1 Nov: necessities 60%, personal 40%, savings 0%. */
const novSplit: SplitSnapshot = {
  effectiveFrom: '2026-11-01',
  shares: [
    { bucketId: 'necessities', bps: 6000 },
    { bucketId: 'personal', bps: 4000 },
    { bucketId: 'savings', bps: 0 },
  ],
}

/** R10,000 received on 2 Nov, using the default split. */
const salary: Income = {
  id: 'i1',
  periodId: NOV,
  amountCents: 10_000_00,
  receivedAt: '2026-11-02',
  createdAt: '2026-11-02T08:00:00Z',
}

/** R50 received on 4 Nov, all of it for Savings (which has no default share). */
const savingsTopUp: Income = {
  id: 'i2',
  periodId: NOV,
  amountCents: 50_00,
  receivedAt: '2026-11-04',
  createdAt: '2026-11-04T08:00:00Z',
  allocation: [{ bucketId: 'savings', bps: 10000 }],
}

function context(overrides: Partial<ExpenseContext> = {}): ExpenseContext {
  return {
    buckets,
    categories,
    incomes: [salary],
    transactions: [],
    snapshots: [novSplit],
    ...overrides,
  }
}

function expense(overrides: Partial<ExpenseInput> = {}): ExpenseInput {
  return { amountCents: 50_00, categoryId: 'fun', occurredAt: '2026-11-10', ...overrides }
}

function spent(bucketId: string, amountCents: number): Transaction {
  return {
    id: `t-${bucketId}-${amountCents}`,
    periodId: NOV,
    amountCents,
    categoryId: 'fun',
    bucketId,
    occurredAt: '2026-11-05',
    createdAt: '2026-11-05T09:00:00Z',
  }
}

const NEW_ID = 'new-id'
const NOW = '2026-11-10T12:00:00Z'

function log(ctx: ExpenseContext, input: ExpenseInput): ExpenseResult {
  return logExpense(ctx, input, NEW_ID, NOW)
}

function ok(result: ExpenseResult): Transaction {
  if ('error' in result) throw new Error(`expected success, got: ${result.error.code}`)
  return result.transaction
}

/** Returns the error code, so tests read as `expect(fail(...)).toBe('BAD_AMOUNT')`. */
function fail(result: ExpenseResult): string {
  if ('transaction' in result) throw new Error('expected an error')
  return result.error.code
}

describe('logExpense: checking the input', () => {
  it('rejects zero, negative and fractional amounts', () => {
    expect(fail(log(context(), expense({ amountCents: 0 })))).toBe('BAD_AMOUNT')
    expect(fail(log(context(), expense({ amountCents: -5_00 })))).toBe('BAD_AMOUNT')
    expect(fail(log(context(), expense({ amountCents: 12.5 })))).toBe('BAD_AMOUNT')
  })

  it('rejects a date that is not a real calendar date', () => {
    expect(fail(log(context(), expense({ occurredAt: '2026-13-01' })))).toBe('BAD_DATE')
    expect(fail(log(context(), expense({ occurredAt: '10/11/2026' })))).toBe('BAD_DATE')
  })

  it('rejects an unknown category', () => {
    expect(fail(log(context(), expense({ categoryId: 'nope' })))).toBe('CATEGORY_NOT_FOUND')
  })
})

describe('logExpense: the transaction it builds', () => {
  it('fills in every field, taking the bucket from the category', () => {
    const t = ok(log(context(), expense({ note: 'Cinema' })))
    expect(t).toEqual({
      id: NEW_ID,
      periodId: NOV,
      amountCents: 50_00,
      categoryId: 'fun',
      bucketId: 'personal',
      occurredAt: '2026-11-10',
      createdAt: NOW,
      note: 'Cinema',
    })
  })

  it('trims the note, and leaves it out when it is blank', () => {
    expect(ok(log(context(), expense({ note: '  lunch  ' }))).note).toBe('lunch')
    expect(ok(log(context(), expense({ note: '   ' })))).not.toHaveProperty('note')
  })

  it('puts the expense in the period of its own date, not today', () => {
    const t = ok(log(context(), expense({ occurredAt: '2026-11-03' })))
    expect(t.periodId).toBe(periodForDate('2026-11-03').id)
  })

  it('saves no bucket for a category that has none', () => {
    expect(ok(log(context(), expense({ categoryId: 'misc' }))).bucketId).toBeNull()
  })

  it('treats a category pointing at a missing bucket as unallocated', () => {
    expect(ok(log(context(), expense({ categoryId: 'ghost' }))).bucketId).toBeNull()
  })

  it('logs unallocated expenses even before any split or income exists', () => {
    const empty = context({ incomes: [], snapshots: [] })
    expect(ok(log(empty, expense({ categoryId: 'misc' }))).bucketId).toBeNull()
  })
})

describe('logExpense: applying the bucket rule', () => {
  it('allows a bucket that has a share', () => {
    expect(ok(log(context(), expense())).bucketId).toBe('personal')
  })

  it('allows overspending a bucket that has a share', () => {
    const ctx = context({ transactions: [spent('personal', 4_000_00)] })
    expect(ok(log(ctx, expense({ amountCents: 500_00 }))).amountCents).toBe(500_00)
  })

  it('refuses an archived bucket', () => {
    expect(fail(log(context(), expense({ categoryId: 'trip' })))).toBe('BUCKET_ARCHIVED')
  })

  it('refuses a 0% bucket that has no money', () => {
    expect(fail(log(context(), expense({ categoryId: 'rainy' })))).toBe('NO_SHARE_OR_BALANCE')
  })

  it('allows a 0% bucket while an income allocated money to it', () => {
    const ctx = context({ incomes: [salary, savingsTopUp] })
    expect(ok(log(ctx, expense({ categoryId: 'rainy' }))).bucketId).toBe('savings')
  })

  it('refuses a 0% bucket once its allocated money is used up', () => {
    const usedUp = context({
      incomes: [salary, savingsTopUp],
      transactions: [spent('savings', 50_00)],
    })
    expect(fail(log(usedUp, expense({ categoryId: 'rainy' })))).toBe('NO_SHARE_OR_BALANCE')

    const oneCentLeft = context({
      incomes: [salary, savingsTopUp],
      transactions: [spent('savings', 49_99)],
    })
    expect(ok(log(oneCentLeft, expense({ categoryId: 'rainy' }))).bucketId).toBe('savings')
  })

  it('uses the split in force on the expense date, not today', () => {
    // October: all money to necessities, nothing to personal. November: 40% to personal.
    const octSplit: SplitSnapshot = {
      effectiveFrom: '2026-10-01',
      shares: [
        { bucketId: 'necessities', bps: 10000 },
        { bucketId: 'personal', bps: 0 },
        { bucketId: 'savings', bps: 0 },
      ],
    }
    const ctx = context({ snapshots: [octSplit, novSplit] })
    expect(fail(log(ctx, expense({ occurredAt: '2026-10-20' })))).toBe('NO_SHARE_OR_BALANCE')
    expect(ok(log(ctx, expense({ occurredAt: '2026-11-20' }))).bucketId).toBe('personal')
  })

  it('treats a date before the first split as having no share', () => {
    expect(fail(log(context(), expense({ occurredAt: '2026-09-15' })))).toBe(
      'NO_SHARE_OR_BALANCE',
    )
  })
})

describe('logExpense: logging as unallocated', () => {
  it('drops the bucket but keeps the category', () => {
    const t = ok(log(context(), expense({ unallocated: true })))
    expect(t.bucketId).toBeNull()
    expect(t.categoryId).toBe('fun')
  })

  it('gets past a 0% bucket with no money, which is refused without the flag', () => {
    expect(fail(log(context(), expense({ categoryId: 'rainy' })))).toBe('NO_SHARE_OR_BALANCE')
    expect(ok(log(context(), expense({ categoryId: 'rainy', unallocated: true }))).bucketId).toBeNull()
  })

  it('gets past an archived bucket', () => {
    expect(ok(log(context(), expense({ categoryId: 'trip', unallocated: true }))).bucketId).toBeNull()
  })

  it('does not use up the money of the bucket it skipped', () => {
    // Savings has R50 from a top-up. Logging R50 as unallocated leaves that money untouched.
    const first = ok(
      log(
        context({ incomes: [salary, savingsTopUp] }),
        expense({ categoryId: 'rainy', amountCents: 50_00, unallocated: true }),
      ),
    )
    const ctx = context({ incomes: [salary, savingsTopUp], transactions: [first] })
    expect(ok(log(ctx, expense({ categoryId: 'rainy' }))).bucketId).toBe('savings')
  })

  it('still checks the amount, the date and the category', () => {
    expect(fail(log(context(), expense({ unallocated: true, amountCents: 0 })))).toBe('BAD_AMOUNT')
    expect(fail(log(context(), expense({ unallocated: true, occurredAt: 'x' })))).toBe('BAD_DATE')
    expect(fail(log(context(), expense({ unallocated: true, categoryId: 'nope' })))).toBe(
      'CATEGORY_NOT_FOUND',
    )
  })

  it('behaves as before when the flag is false', () => {
    expect(ok(log(context(), expense({ unallocated: false }))).bucketId).toBe('personal')
  })
})

/* ------------------------------------------------------------------ */
/* editExpense: change a saved expense and re-check only what moved    */
/* ------------------------------------------------------------------ */

/** A saved expense in Personal, on 5 Nov. Override what each test cares about. */
function saved(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 't1',
    periodId: NOV,
    amountCents: 50_00,
    categoryId: 'fun',
    bucketId: 'personal',
    occurredAt: '2026-11-05',
    createdAt: '2026-11-05T09:00:00Z',
    note: 'old note',
    ...overrides,
  }
}

/** A context holding that one saved expense. */
function withSaved(
  overrides: Partial<Transaction> = {},
  ctxOverrides: Partial<ExpenseContext> = {},
): ExpenseContext {
  return context({ transactions: [saved(overrides)], ...ctxOverrides })
}

function edit(ctx: ExpenseContext, id: string, input: ExpenseInput): ExpenseResult {
  return editExpense(ctx, id, input)
}

/** Keeps the saved date, so the bucket rule is not re-run for the date. */
const SAME_DAY = { occurredAt: '2026-11-05' }

describe('editExpense: checking the input', () => {
  it('rejects an unknown id', () => {
    expect(fail(edit(withSaved(), 'nope', expense()))).toBe('NOT_FOUND')
  })

  it('rejects a bad amount, date or category', () => {
    const ctx = withSaved()
    expect(fail(edit(ctx, 't1', expense({ amountCents: 0 })))).toBe('BAD_AMOUNT')
    expect(fail(edit(ctx, 't1', expense({ occurredAt: '2026-13-01' })))).toBe('BAD_DATE')
    expect(fail(edit(ctx, 't1', expense({ categoryId: 'nope' })))).toBe('CATEGORY_NOT_FOUND')
  })
})

describe('editExpense: the transaction it builds', () => {
  it('keeps the id and createdAt and replaces the other fields', () => {
    const t = ok(
      edit(withSaved(), 't1', expense({ amountCents: 75_00, occurredAt: '2026-11-08', note: 'new note' })),
    )
    expect(t).toEqual({
      id: 't1',
      periodId: NOV,
      amountCents: 75_00,
      categoryId: 'fun',
      bucketId: 'personal',
      occurredAt: '2026-11-08',
      createdAt: '2026-11-05T09:00:00Z',
      note: 'new note',
    })
  })

  it('trims the note, and leaves it out when it is blank', () => {
    const ctx = withSaved()
    expect(ok(edit(ctx, 't1', expense({ ...SAME_DAY, note: '  lunch  ' }))).note).toBe('lunch')
    expect(ok(edit(ctx, 't1', expense({ ...SAME_DAY, note: '   ' })))).not.toHaveProperty('note')
  })

  it('moves the expense to the period of its new date', () => {
    const t = ok(edit(withSaved(), 't1', expense({ occurredAt: '2026-12-03' })))
    expect(t.periodId).toBe(periodForDate('2026-12-03').id)
  })

  it('does not change the list it was given', () => {
    const ctx = withSaved()
    edit(ctx, 't1', expense({ amountCents: 99_00 }))
    expect(ctx.transactions[0]).toEqual(saved())
  })
})

describe('editExpense: which bucket it ends up in', () => {
  it('keeps the saved bucket while the category is unchanged', () => {
    // The category now points at Personal, but this expense was saved in Necessities.
    const ctx = withSaved({ bucketId: 'necessities' })
    expect(ok(edit(ctx, 't1', expense({ ...SAME_DAY, note: 'fixed typo' }))).bucketId).toBe(
      'necessities',
    )
  })

  it('takes the bucket of a new category', () => {
    expect(ok(edit(withSaved(), 't1', expense({ categoryId: 'rent' }))).bucketId).toBe(
      'necessities',
    )
  })

  it('drops the bucket but keeps the category when logged as unallocated', () => {
    const t = ok(edit(withSaved(), 't1', expense({ ...SAME_DAY, unallocated: true })))
    expect(t.bucketId).toBeNull()
    expect(t.categoryId).toBe('fun')
  })

  it('keeps an unallocated expense unallocated while the category is unchanged', () => {
    const ctx = withSaved({ bucketId: null })
    expect(ok(edit(ctx, 't1', expense({ ...SAME_DAY }))).bucketId).toBeNull()
  })
})

describe('editExpense: applying the bucket rule', () => {
  it('refuses a move to a 0% bucket that has no money', () => {
    expect(fail(edit(withSaved(), 't1', expense({ ...SAME_DAY, categoryId: 'rainy' })))).toBe(
      'NO_SHARE_OR_BALANCE',
    )
  })

  it('refuses a move to an archived bucket', () => {
    expect(fail(edit(withSaved(), 't1', expense({ ...SAME_DAY, categoryId: 'trip' })))).toBe(
      'BUCKET_ARCHIVED',
    )
  })

  it('allows a move to a 0% bucket that has money', () => {
    const ctx = withSaved({}, { incomes: [salary, savingsTopUp] })
    expect(ok(edit(ctx, 't1', expense({ ...SAME_DAY, categoryId: 'rainy' }))).bucketId).toBe(
      'savings',
    )
  })

  it('does not count the expense being edited as already spent', () => {
    // Savings has R50 and this expense already uses all of it. Moving its date
    // must not make it compete with itself.
    const ctx = withSaved(
      { categoryId: 'rainy', bucketId: 'savings', amountCents: 50_00 },
      { incomes: [salary, savingsTopUp] },
    )
    const t = ok(
      edit(ctx, 't1', expense({ categoryId: 'rainy', amountCents: 50_00, occurredAt: '2026-11-07' })),
    )
    expect(t.bucketId).toBe('savings')
  })

  it('does count other expenses', () => {
    const ctx = context({
      incomes: [salary, savingsTopUp],
      transactions: [
        saved({ categoryId: 'rainy', bucketId: 'savings', amountCents: 10_00 }),
        spent('savings', 50_00),
      ],
    })
    expect(
      fail(edit(ctx, 't1', expense({ categoryId: 'rainy', occurredAt: '2026-11-07' }))),
    ).toBe('NO_SHARE_OR_BALANCE')
  })

  it('does not re-run the rule when only the amount or note changes', () => {
    // Savings has no money here, yet fixing the amount of an expense already in it is fine.
    const ctx = withSaved({ categoryId: 'rainy', bucketId: 'savings' })
    const t = ok(edit(ctx, 't1', expense({ ...SAME_DAY, categoryId: 'rainy', amountCents: 99_00 })))
    expect(t.amountCents).toBe(99_00)
  })

  it('lets you fix the amount or note of an expense in a bucket archived since', () => {
    const ctx = withSaved({ categoryId: 'trip', bucketId: 'holiday' })
    const t = ok(
      edit(ctx, 't1', expense({ ...SAME_DAY, categoryId: 'trip', amountCents: 99_00, note: 'fixed' })),
    )
    expect(t.bucketId).toBe('holiday')
  })

  it('refuses moving the date of an expense in an archived bucket', () => {
    const ctx = withSaved({ categoryId: 'trip', bucketId: 'holiday' })
    expect(fail(edit(ctx, 't1', expense({ categoryId: 'trip', occurredAt: '2026-11-06' })))).toBe(
      'BUCKET_ARCHIVED',
    )
  })

  it('uses the split in force on the new date', () => {
    const octSplit: SplitSnapshot = {
      effectiveFrom: '2026-10-01',
      shares: [
        { bucketId: 'necessities', bps: 10000 },
        { bucketId: 'personal', bps: 0 },
        { bucketId: 'savings', bps: 0 },
      ],
    }
    const ctx = withSaved({}, { snapshots: [octSplit, novSplit] })
    expect(fail(edit(ctx, 't1', expense({ occurredAt: '2026-10-20' })))).toBe('NO_SHARE_OR_BALANCE')
  })
})