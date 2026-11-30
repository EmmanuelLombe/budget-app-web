import { useMemo } from 'react'
import Card from '../../components/ui/Card'
import { formatZAR } from '../../lib/money'
import type { Transaction } from '../../lib/types'
import { useBudgetStore } from '../../store/useBudgetStore'

const RECENT_COUNT = 20

/** Newest expense date first; the same day goes by when it was logged. */
function newestFirst(a: Transaction, b: Transaction): number {
  return b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt)
}

export default function RecentExpenses() {
  const transactions = useBudgetStore((s) => s.transactions)
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)

  const rows = useMemo(
    () => [...transactions].sort(newestFirst).slice(0, RECENT_COUNT),
    [transactions],
  )

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Unknown category'
  // The bucket saved on the transaction, not the category's current one.
  const bucketName = (id: string | null) =>
    id === null ? 'Unallocated' : (buckets.find((b) => b.id === id)?.name ?? 'Unknown bucket')

  return (
    <Card>
      <h2 className="text-xl">Recent expenses</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No expenses yet. Log your first one above.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {rows.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="break-words">{categoryName(t.categoryId)}</p>
                <p className="break-words text-sm text-muted">
                  {t.occurredAt} · {bucketName(t.bucketId)}
                  {t.note ? ` · ${t.note}` : ''}
                </p>
              </div>
              <span className="shrink-0">{formatZAR(t.amountCents)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}