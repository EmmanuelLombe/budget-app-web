import { useEffect, useMemo, useState } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { formatZAR } from '../../lib/money'
import {
  ALL,
  NO_FILTERS,
  UNALLOCATED,
  filterTransactions,
  groupByDay,
  hasFilters,
  sumCents,
  type TransactionFilters,
} from '../../lib/transactionList'
import type { Transaction } from '../../lib/types'
import { useBudgetStore } from '../../store/useBudgetStore'

const INITIAL_DAYS = 10
const MORE_DAYS = 10
const UNDO_SECONDS = 8

const smallButton = 'rounded-lg border border-line px-3 py-2 text-sm'
const fieldClass =
  'w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 dark:border-white/20'

/** "Mon, 30 Nov 2026". Noon avoids any time-zone shift moving the date. */
function formatDay(date: string): string {
  return new Intl.DateTimeFormat('en-ZA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

interface Props {
  /** Called when the user presses Edit on a row. */
  onEdit: (transaction: Transaction) => void
}

export default function ExpenseList({ onEdit }: Props) {
  const transactions = useBudgetStore((s) => s.transactions)
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)
  const deleteExpense = useBudgetStore((s) => s.deleteExpense)
  const restoreExpense = useBudgetStore((s) => s.restoreExpense)

  // Filters live only in this component, so they reset each time the page is opened.
  const [filters, setFilters] = useState<TransactionFilters>(NO_FILTERS)
  const [days, setDays] = useState(INITIAL_DAYS)

  // The last deleted expense, kept for a few seconds so it can be put back.
  const [undo, setUndo] = useState<Transaction | null>(null)

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), UNDO_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [undo])

  const filtered = useMemo(
    () => filterTransactions(transactions, categories, filters),
    [transactions, categories, filters],
  )
  const groups = useMemo(() => groupByDay(filtered), [filtered])
  const visible = groups.slice(0, days)
  const hiddenDays = groups.length - visible.length

  const bucketOptions = useMemo(
    () => [...buckets].sort((a, b) => a.sortOrder - b.sortOrder),
    [buckets],
  )

  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? 'Unknown category'
  // The bucket saved on the transaction, not the category's current one.
  const bucketName = (id: string | null) =>
    id === null ? 'Unallocated' : (buckets.find((b) => b.id === id)?.name ?? 'Unknown bucket')

  function changeFilters(patch: Partial<TransactionFilters>) {
    setFilters((current) => ({ ...current, ...patch }))
    setDays(INITIAL_DAYS)
  }

  function clearFilters() {
    setFilters(NO_FILTERS)
    setDays(INITIAL_DAYS)
  }

  function handleDelete(t: Transaction) {
    const error = deleteExpense(t.id)
    if (!error) setUndo(t)
  }

  function handleUndo() {
    if (!undo) return
    restoreExpense(undo)
    setUndo(null)
  }

  const filtering = hasFilters(filters)

  return (
    <Card>
      <h2 className="text-xl">Expenses</h2>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="expense-search" className="block text-sm text-muted">
            Search
          </label>
          <input
            id="expense-search"
            type="search"
            autoComplete="off"
            placeholder="Description or category"
            value={filters.text}
            onChange={(e) => changeFilters({ text: e.target.value })}
            className={`mt-1 ${fieldClass}`}
          />
        </div>
        <div>
          <label htmlFor="expense-filter-category" className="block text-sm text-muted">
            Category
          </label>
          <select
            id="expense-filter-category"
            value={filters.categoryId}
            onChange={(e) => changeFilters({ categoryId: e.target.value })}
            className={`mt-1 ${fieldClass}`}
          >
            <option value={ALL}>All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="expense-filter-bucket" className="block text-sm text-muted">
            Bucket
          </label>
          <select
            id="expense-filter-bucket"
            value={filters.bucketId}
            onChange={(e) => changeFilters({ bucketId: e.target.value })}
            className={`mt-1 ${fieldClass}`}
          >
            <option value={ALL}>All buckets</option>
            {bucketOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.archivedAt ? `${b.name} (archived)` : b.name}
              </option>
            ))}
            <option value={UNALLOCATED}>Unallocated</option>
          </select>
        </div>
      </div>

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

      {transactions.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No expenses yet. Log your first one above.</p>
      ) : filtered.length === 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
          <p>No expenses match these filters.</p>
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p>
              {filtered.length} {filtered.length === 1 ? 'expense' : 'expenses'} ·{' '}
              {formatZAR(sumCents(filtered))}
            </p>
            {filtering && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>

          <div className="mt-4 space-y-6">
            {visible.map((group) => (
              <section key={group.date} aria-label={formatDay(group.date)}>
                <div className="flex items-baseline justify-between gap-4 text-sm text-muted">
                  <h3>{formatDay(group.date)}</h3>
                  <span>{formatZAR(group.totalCents)}</span>
                </div>
                <ul className="mt-2 divide-y divide-line">
                  {group.transactions.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="break-words">{categoryName(t.categoryId)}</p>
                        <p className="break-words text-sm text-muted">
                          {bucketName(t.bucketId)}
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
              </section>
            ))}
          </div>

          {hiddenDays > 0 && (
            <div className="mt-6">
              <Button variant="secondary" onClick={() => setDays((d) => d + MORE_DAYS)}>
                Show earlier days
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}