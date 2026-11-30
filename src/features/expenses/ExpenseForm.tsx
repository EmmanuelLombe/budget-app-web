import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { lastUsedCategoryId, orderCategories } from '../../lib/categoryOrder'
import { todayISO } from '../../lib/dates'
import type { ExpenseError } from '../../lib/expenses'
import { expenseErrorMessage } from '../../lib/expenseMessages'
import { isValidISODate } from '../../lib/incomes'
import { parseToCents } from '../../lib/money'
import { useBudgetStore } from '../../store/useBudgetStore'

const inputClass =
  'w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 dark:border-white/20'

export default function ExpenseForm() {
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)
  const transactions = useBudgetStore((s) => s.transactions)
  const addExpense = useBudgetStore((s) => s.addExpense)

  // Most recently used first, so a repeat expense is one tap.
  const ordered = useMemo(
    () => orderCategories(categories, transactions),
    [categories, transactions],
  )

  const amountRef = useRef<HTMLInputElement>(null)
  const [amountText, setAmountText] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(() =>
    lastUsedCategoryId(categories, transactions),
  )
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState<ExpenseError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const cents = parseToCents(amountText)
  const amountInvalid = amountText.trim() !== '' && cents === null
  const dateValid = isValidISODate(date)
  const canSave = cents !== null && cents > 0 && categoryId !== null && dateValid

  // Where this expense will go, from the chosen category.
  const category = categories.find((c) => c.id === categoryId)
  const targetBucket = category?.bucketId
    ? buckets.find((b) => b.id === category.bucketId)
    : undefined
  const destination = category ? (targetBucket ? targetBucket.name : 'Unallocated') : null

  /** Any edit clears the last message. */
  function touch() {
    setError(null)
    setNotice(null)
  }

  function save(unallocated: boolean) {
    if (cents === null || categoryId === null || !canSave) return
    const err = addExpense({
      amountCents: cents,
      categoryId,
      occurredAt: date,
      note,
      ...(unallocated ? { unallocated: true } : {}),
    })
    if (err) {
      setError(err)
      setNotice(null)
      return
    }
    // Keep the category and date, so logging several in a row is quick.
    setAmountText('')
    setNote('')
    setError(null)
    setNotice('Expense added.')
    amountRef.current?.focus()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    save(false)
  }

  // After these two refusals the user can still record the spending as unallocated.
  const canOverride = error?.code === 'NO_SHARE_OR_BALANCE' || error?.code === 'BUCKET_ARCHIVED'

  return (
    <Card>
      <h2 className="text-xl">Log an expense</h2>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="expense-amount" className="block text-sm font-medium">
            Amount (R)
          </label>
          <input
            id="expense-amount"
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            placeholder="e.g. 125,50"
            value={amountText}
            onChange={(e) => {
              setAmountText(e.target.value)
              touch()
            }}
            aria-invalid={amountInvalid}
            className={`mt-1 ${inputClass}`}
          />
          {amountInvalid && (
            <p className="mt-1 text-sm text-red-600 dark:text-red-400">
              Numbers only, with up to 2 decimals, like 125 or 125,50.
            </p>
          )}
        </div>

        <div>
          <span id="expense-category-label" className="block text-sm font-medium">
            Category
          </span>
          <div
            role="group"
            aria-labelledby="expense-category-label"
            className="mt-2 flex flex-wrap gap-2"
          >
            {ordered.map((c) => {
              const selected = c.id === categoryId
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setCategoryId(c.id)
                    touch()
                  }}
                  className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                    selected
                      ? 'border-ink bg-ink text-page'
                      : 'border-line bg-card text-ink'
                  }`}
                >
                  {c.name}
                </button>
              )
            })}
          </div>
          {destination && (
            <p className="mt-2 text-sm text-muted">Goes to: {destination}</p>
          )}
        </div>

        <div>
          <label htmlFor="expense-date" className="block text-sm font-medium">
            Date
          </label>
          <input
            id="expense-date"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              touch()
            }}
            className={`mt-1 ${inputClass}`}
          />
        </div>

        <div>
          <label htmlFor="expense-note" className="block text-sm font-medium">
            Note <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="expense-note"
            value={note}
            maxLength={80}
            placeholder="e.g. Lunch with Sam"
            onChange={(e) => setNote(e.target.value)}
            className={`mt-1 ${inputClass}`}
          />
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-line p-3 text-sm">
            <p className="text-red-600 dark:text-red-400">
              {expenseErrorMessage(error, { bucketName: targetBucket?.name })}
            </p>
            {canOverride && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => save(true)}>
                  Log as unallocated
                </Button>
                <Link
                  to="/buckets"
                  className="rounded-full border border-line bg-card px-5 py-2 text-sm font-medium text-ink transition-opacity hover:opacity-85"
                >
                  Go to split screen
                </Link>
              </div>
            )}
          </div>
        )}
        {notice && (
          <p role="status" className="text-sm text-muted">
            {notice}
          </p>
        )}

        <Button variant="primary" type="submit" disabled={!canSave}>
          Add expense
        </Button>
      </form>
    </Card>
  )
}