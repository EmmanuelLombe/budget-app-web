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
  | 'NOT_FOUND'
  | 'ALREADY_EXISTS'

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

/** Checks the fields every expense needs. Returns the category, or the first problem. */
function checkFields(
  ctx: ExpenseContext,
  input: ExpenseInput,
): { category: Category } | { error: ExpenseError } {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    return { error: { code: 'BAD_AMOUNT' } }
  }
  if (!isValidISODate(input.occurredAt)) return { error: { code: 'BAD_DATE' } }
  const category = ctx.categories.find((c) => c.id === input.categoryId)
  if (!category) return { error: { code: 'CATEGORY_NOT_FOUND' } }
  return { category }
}

/** The bucket a category points at. A missing bucket counts as none (unallocated),
 *  the same way summarisePeriod treats it. */
function bucketOf(ctx: ExpenseContext, category: Category): Bucket | undefined {
  return ctx.buckets.find((b) => b.id === category.bucketId)
}

/** Runs the bucket rule for one bucket on one date. No bucket (unallocated) always passes.
 *  The allocated and spent figures come from summarisePeriod, so they always match what
 *  the dashboard shows. A bucket missing from the summary has neither. */
function checkBucket(
  ctx: ExpenseContext,
  bucket: Bucket | undefined,
  date: ISODate,
  periodId: string,
): ExpenseError | null {
  if (!bucket) return null
  const summary = summarisePeriod({
    periodId,
    buckets: ctx.buckets,
    incomes: ctx.incomes,
    transactions: ctx.transactions,
    snapshots: ctx.snapshots,
  }).buckets.find((b) => b.bucketId === bucket.id)

  return canLogExpense({
    bucketId: bucket.id,
    isArchived: Boolean(bucket.archivedAt),
    shareBps: shareOn(ctx.snapshots, date, bucket.id),
    allocatedCents: summary?.allocatedCents ?? 0,
    spentCents: summary?.spentCents ?? 0,
  })
}

function buildTransaction(
  id: string,
  createdAt: ISODateTime,
  periodId: string,
  input: ExpenseInput,
  bucketId: string | null,
): Transaction {
  const note = input.note?.trim()
  return {
    id,
    periodId,
    amountCents: input.amountCents,
    categoryId: input.categoryId,
    bucketId,
    occurredAt: input.occurredAt,
    createdAt,
    ...(note ? { note } : {}),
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
  const fields = checkFields(ctx, input)
  if ('error' in fields) return fields

  const periodId = periodForDate(input.occurredAt).id
  // The user can choose to log as unallocated.
  const bucket = input.unallocated ? undefined : bucketOf(ctx, fields.category)

  const error = checkBucket(ctx, bucket, input.occurredAt, periodId)
  if (error) return { error }

  return {
    transaction: buildTransaction(id, createdAt, periodId, input, bucket ? bucket.id : null),
  }
}

/** Changes a saved expense and returns the new version. The id and createdAt are kept.
 *
 *  - The bucket stays as it was saved while the category is unchanged, so editing a note
 *    never moves an old expense because a category was re-linked later. A new category
 *    brings its own bucket, and `unallocated` drops the bucket.
 *  - The bucket rule runs again only if the bucket or the date changed. Fixing an amount
 *    or a note always works, even in a bucket that has been archived since.
 *  - When the rule runs, the expense being edited is left out of what counts as spent,
 *    so it never competes with itself. */
export function editExpense(
  ctx: ExpenseContext,
  id: string,
  input: ExpenseInput,
): ExpenseResult {
  const existing = ctx.transactions.find((t) => t.id === id)
  if (!existing) return { error: { code: 'NOT_FOUND' } }

  const fields = checkFields(ctx, input)
  if ('error' in fields) return fields

  const periodId = periodForDate(input.occurredAt).id

  let bucket: Bucket | undefined
  if (input.unallocated) {
    bucket = undefined
  } else if (input.categoryId !== existing.categoryId) {
    bucket = bucketOf(ctx, fields.category)
  } else {
    bucket =
      existing.bucketId === null
        ? undefined
        : ctx.buckets.find((b) => b.id === existing.bucketId)
  }
  const bucketId = bucket ? bucket.id : null

  const moved = bucketId !== existing.bucketId || input.occurredAt !== existing.occurredAt
  if (moved) {
    const others = { ...ctx, transactions: ctx.transactions.filter((t) => t.id !== id) }
    const error = checkBucket(others, bucket, input.occurredAt, periodId)
    if (error) return { error }
  }

  return {
    transaction: buildTransaction(existing.id, existing.createdAt, periodId, input, bucketId),
  }
}