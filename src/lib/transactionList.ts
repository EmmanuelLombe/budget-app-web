import type { Category, Cents, ISODate, Transaction } from './types'

/** The "no filter" value for the category and bucket pickers. */
export const ALL = ''
/** The bucket filter value that means "expenses with no bucket". */
export const UNALLOCATED = '__unallocated__'

export interface TransactionFilters {
  categoryId: string // a category id, or ALL
  bucketId: string // a bucket id, UNALLOCATED, or ALL
  text: string // searched in the note and the category name
}

export const NO_FILTERS: TransactionFilters = { categoryId: ALL, bucketId: ALL, text: '' }

export function hasFilters(filters: TransactionFilters): boolean {
  return filters.categoryId !== ALL || filters.bucketId !== ALL || filters.text.trim() !== ''
}

/** The transactions that pass every filter, in their original order. */
export function filterTransactions(
  transactions: Transaction[],
  categories: Category[],
  filters: TransactionFilters,
): Transaction[] {
  const categoryNames = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]))
  const needle = filters.text.trim().toLowerCase()

  return transactions.filter((t) => {
    if (filters.categoryId !== ALL && t.categoryId !== filters.categoryId) return false

    if (filters.bucketId === UNALLOCATED) {
      if (t.bucketId !== null) return false
    } else if (filters.bucketId !== ALL && t.bucketId !== filters.bucketId) {
      return false
    }

    if (needle === '') return true
    const note = (t.note ?? '').toLowerCase()
    const category = categoryNames.get(t.categoryId) ?? ''
    return note.includes(needle) || category.includes(needle)
  })
}

export interface DayGroup {
  date: ISODate
  totalCents: Cents
  transactions: Transaction[]
}

/** Newest expense date first; on the same day, the most recently logged first. */
function newestFirst(a: Transaction, b: Transaction): number {
  if (a.occurredAt !== b.occurredAt) return a.occurredAt < b.occurredAt ? 1 : -1
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1
  return 0
}

/** Groups transactions by the day they happened, newest day first, with a total per day. */
export function groupByDay(transactions: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const t of [...transactions].sort(newestFirst)) {
    const last = groups[groups.length - 1]
    if (last && last.date === t.occurredAt) {
      last.transactions.push(t)
      last.totalCents += t.amountCents
    } else {
      groups.push({ date: t.occurredAt, totalCents: t.amountCents, transactions: [t] })
    }
  }
  return groups
}

export function sumCents(transactions: Transaction[]): Cents {
  return transactions.reduce((sum, t) => sum + t.amountCents, 0)
}