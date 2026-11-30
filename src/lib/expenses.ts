import { isValidISODate } from './incomes'
import { periodForDate } from './periods'
import { splitInForce } from './split'
import { summarisePeriod } from './summary'
import type {
  Bps,
  Bucket,
  Category,
  Cents,
  ISODate,
  ISODateTime,
  Income,
  SplitSnapshot,
  Transaction,
} from './types'

export interface ExpenseCheckInput {
  bucketId: string | null // null = unallocated
  isArchived: boolean
  shareBps: Bps // share in the split in force on the expense date
  allocatedCents: Cents // income allocated to this bucket in the expense's period
  spentCents: Cents // already spent from this bucket in that period
}

/** Why an expense was refused. Same shape as the other lib errors ({ code }). */
export type ExpenseErrorCode =
  | 'BAD_AMOUNT'
  | 'BAD_DATE'
  | 'CATEGORY_NOT_FOUND'
  | 'BUCKET_ARCHIVED'
  | 'NO_SHARE_OR_BALANCE'

export type ExpenseError = { code: ExpenseErrorCode }

/** Returns an error, or null when the expense can be logged.
 *
 *  Rules:
 *  - No bucket (unallocated) always works: it is the place for expenses that fit nowhere.
 *  - An archived bucket takes no new expenses.
 *  - An active bucket takes expenses if it has a share in the split on the expense date,
 *    or still has allocated money left from earlier in the period.
 *    A bucket at 0% with nothing left is refused, to prompt the user to allocate money to it.
 *  - Overspending is allowed while the bucket has a share (it happens in real life,
 *    and the dashboard shows it). The expense amount itself is not checked. */
export function canLogExpense(input: ExpenseCheckInput): ExpenseError | null {
  if (input.bucketId === null) return null
  if (input.isArchived) return { code: 'BUCKET_ARCHIVED' }

  const hasShare = input.shareBps > 0
  const hasUnspentMoney = input.allocatedCents - input.spentCents > 0

  return hasShare || hasUnspentMoney ? null : { code: 'NO_SHARE_OR_BALANCE' }
}

/** What the user types in. The bucket is not chosen here: it comes from the category. */
export interface ExpenseInput {
  amountCents: Cents
  categoryId: string
  occurredAt: ISODate
  note?: string
  /** True to log this expense as unallocated even though its category has a bucket.
   *  The category is kept (for analytics); only the bucket is dropped. The screen offers
   *  this after a refusal, so the user can still record spending that really happened. */
  unallocated?: boolean
}

/** Everything logExpense needs to look at. The store passes its own data in. */
export interface ExpenseContext {
  buckets: Bucket[]
  categories: Category[]
  incomes: Income[]
  transactions: Transaction[]
  snapshots: SplitSnapshot[]
}

export type ExpenseResult = { transaction: Transaction } | { error: ExpenseError }

/** The share a bucket has in the split in force on a date. No split yet means no share. */
function shareOn(snapshots: SplitSnapshot[], date: ISODate, bucketId: string): Bps {
  try {
    const shares = splitInForce(snapshots, date).shares
    return shares.find((s) => s.bucketId === bucketId)?.bps ?? 0
  } catch {
    return 0
  }
}

/** Checks an expense and, if it is allowed, builds the transaction to save.
 *  id and createdAt are passed in so this stays pure (the store makes them). */
export function logExpense(
  ctx: ExpenseContext,
  input: ExpenseInput,
  id: string,
  createdAt: ISODateTime,
): ExpenseResult {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    return { error: { code: 'BAD_AMOUNT' } }
  }
  if (!isValidISODate(input.occurredAt)) return { error: { code: 'BAD_DATE' } }

  const category = ctx.categories.find((c) => c.id === input.categoryId)
  if (!category) return { error: { code: 'CATEGORY_NOT_FOUND' } }

  const periodId = periodForDate(input.occurredAt).id

  // The user can choose to log as unallocated. A category pointing at a missing bucket
  // also counts as unallocated, the same way summarisePeriod treats it.
  const bucket = input.unallocated
    ? undefined
    : ctx.buckets.find((b) => b.id === category.bucketId)
  const bucketId = bucket ? bucket.id : null

  // The allocated and spent figures come from summarisePeriod, so they always
  // match what the dashboard shows. A bucket missing from the summary has neither.
  const summary =
    bucketId === null
      ? undefined
      : summarisePeriod({
          periodId,
          buckets: ctx.buckets,
          incomes: ctx.incomes,
          transactions: ctx.transactions,
          snapshots: ctx.snapshots,
        }).buckets.find((b) => b.bucketId === bucketId)

  const error = canLogExpense({
    bucketId,
    isArchived: Boolean(bucket?.archivedAt),
    shareBps: bucketId === null ? 0 : shareOn(ctx.snapshots, input.occurredAt, bucketId),
    allocatedCents: summary?.allocatedCents ?? 0,
    spentCents: summary?.spentCents ?? 0,
  })
  if (error) return { error }

  const note = input.note?.trim()
  return {
    transaction: {
      id,
      periodId,
      amountCents: input.amountCents,
      categoryId: input.categoryId,
      bucketId,
      occurredAt: input.occurredAt,
      createdAt,
      ...(note ? { note } : {}),
    },
  }
}