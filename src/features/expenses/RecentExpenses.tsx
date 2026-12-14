import { useEffect, useMemo, useState } from 'react'
import Card from '../../components/ui/Card'
import { formatZAR } from '../../lib/money'
import type { Transaction } from '../../lib/types'
import { useBudgetStore } from '../../store/useBudgetStore'

const RECENT_COUNT = 20
const UNDO_SECONDS = 8

const smallButton = 'rounded-lg border border-line px-3 py-2 text-sm'

/** Newest expense date first; the same day goes by when it was logged. */
function newestFirst(a: Transaction, b: Transaction): number {
  return b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt)
}

interface Props {
  /** Called when the user presses Edit on a row. */
  onEdit: (transaction: Transaction) => void
}

export default function RecentExpenses({ onEdit }: Props) {
  const transactions = useBudgetStore((s) => s.transactions)
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)
  const deleteExpense = useBudgetStore((s) => s.deleteExpense)
  const restoreExpense = useBudgetStore((s) => s.restoreExpense)

  // The last deleted expense, kept for a few seconds so it can be put back.
  const [undo, setUndo] = useState<Transaction | null>(null)

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), UNDO_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [undo])

  const rows = useMemo(
    () => [...transactions].sort(newestFirst).slice(0, RECENT_COUNT),
    [transactions],
  )

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Unknown category'
  // The bucket saved on the transaction, not the category's current one.
  const bucketName = (id: string | null) =>
    id === null ? 'Unallocated' : (buckets.find((b) => b.id === id)?.name ?? 'Unknown bucket')

  function handleDelete(t: Transaction) {
    const error = deleteExpense(t.id)
    if (!error) setUndo(t)
  }

  function handleUndo() {
    if (!undo) return
    restoreExpense(undo)
    setUndo(null)
  }

  return (
    <Card>
      <h2 className="text-xl">Recent expenses</h2>

      {undo && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-line p-3 text-sm"
        >
          <span>Expense deleted.</span>
          <button type="button" className={smallButton} onClick={handleUndo}>
            Undo
          </button>
        </div>
      )}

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
              <div className="flex shrink-0 items-center gap-3">
                <span>{formatZAR(t.amountCents)}</span>
                <button
                  type="button"
                  className={smallButton}
                  aria-label={`Edit ${categoryName(t.categoryId)} expense of ${formatZAR(t.amountCents)}`}
                  onClick={() => onEdit(t)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={smallButton}
                  aria-label={`Delete ${categoryName(t.categoryId)} expense of ${formatZAR(t.amountCents)}`}
                  onClick={() => handleDelete(t)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}