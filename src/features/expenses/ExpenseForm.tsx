import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { categoryErrorMessage } from '../../lib/categoryMessages'
import { lastUsedCategoryId, orderCategories } from '../../lib/categoryOrder'
import { MAX_CATEGORY_NAME_LENGTH, type CategoryError } from '../../lib/categoryRules'
import { todayISO } from '../../lib/dates'
import type { ExpenseError, ExpenseInput } from '../../lib/expenses'
import { expenseErrorMessage } from '../../lib/expenseMessages'
import { isValidISODate } from '../../lib/incomes'
import { parseToCents } from '../../lib/money'
import type { Cents, Transaction } from '../../lib/types'
import { useBudgetStore } from '../../store/useBudgetStore'

const inputClass =
  'w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 dark:border-white/20'

/** The select value for "no bucket". An empty value means nothing is chosen yet. */
const NO_BUCKET = '__none__'

/** 12550 -> "125,50", 12500 -> "125". For filling the box when editing.
 *  The same helper lives in IncomeForm; it could move to lib/money.ts later. */
function centsToInput(cents: Cents): string {
  const rands = Math.floor(cents / 100)
  const rest = cents % 100
  return rest === 0 ? String(rands) : `${rands},${String(rest).padStart(2, '0')}`
}

interface Props {
  /** Pass a saved expense to edit it. Leave out to log a new one. */
  editing?: Transaction
  onDone?: () => void
}

export default function ExpenseForm({ editing, onDone }: Props) {
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)
  const transactions = useBudgetStore((s) => s.transactions)
  const addExpense = useBudgetStore((s) => s.addExpense)
  const updateExpense = useBudgetStore((s) => s.updateExpense)
  const addCategory = useBudgetStore((s) => s.addCategory)

  // Most recently used first, so a repeat expense is one tap.
  const ordered = useMemo(
    () => orderCategories(categories, transactions),
    [categories, transactions],
  )

  const amountRef = useRef<HTMLInputElement>(null)
  const [amountText, setAmountText] = useState(editing ? centsToInput(editing.amountCents) : '')
  const [categoryId, setCategoryId] = useState<string | null>(() =>
    editing ? editing.categoryId : lastUsedCategoryId(categories, transactions),
  )
  const [date, setDate] = useState(editing?.occurredAt ?? todayISO())
  const [note, setNote] = useState(editing?.note ?? '')
  // An expense saved without a bucket stays that way until its category changes.
  const [unallocated, setUnallocated] = useState(editing ? editing.bucketId === null : false)
  const [error, setError] = useState<ExpenseError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // The small "new category" box under the category buttons.
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryBucket, setNewCategoryBucket] = useState('') // '' = not chosen yet
  const [categoryError, setCategoryError] = useState<CategoryError | null>(null)

  const activeBuckets = useMemo(
    () => buckets.filter((b) => !b.archivedAt).sort((a, b) => a.sortOrder - b.sortOrder),
    [buckets],
  )

  const cents = parseToCents(amountText)
  const amountInvalid = amountText.trim() !== '' && cents === null
  const dateValid = isValidISODate(date)
  const canSave = cents !== null && cents > 0 && categoryId !== null && dateValid

  // Where this expense will go, from the chosen category.
  const category = categories.find((c) => c.id === categoryId)
  const targetBucket = category?.bucketId
    ? buckets.find((b) => b.id === category.bucketId)
    : undefined
  const destination = category
    ? unallocated || !targetBucket
      ? 'Unallocated'
      : targetBucket.name
    : null

  /** Any edit clears the last message. */
  function touch() {
    setError(null)
    setNotice(null)
  }

  function save(forceUnallocated: boolean) {
    if (cents === null || categoryId === null || !canSave) return
    const input: ExpenseInput = {
      amountCents: cents,
      categoryId,
      occurredAt: date,
      note,
      ...(unallocated || forceUnallocated ? { unallocated: true } : {}),
    }
    const err = editing ? updateExpense(editing.id, input) : addExpense(input)
    if (err) {
      setError(err)
      setNotice(null)
      return
    }
    if (editing) {
      onDone?.()
      return
    }
    // Keep the category and date, so logging several in a row is quick.
    setAmountText('')
    setNote('')
    setUnallocated(false)
    setError(null)
    setNotice('Expense added.')
    amountRef.current?.focus()
  }

  function closeNewCategory() {
    setAddingCategory(false)
    setNewCategoryName('')
    setNewCategoryBucket('')
    setCategoryError(null)
  }

  function createCategory() {
    if (newCategoryBucket === '') return
    const err = addCategory(
      newCategoryName,
      newCategoryBucket === NO_BUCKET ? null : newCategoryBucket,
    )
    if (err) {
      setCategoryError(err)
      return
    }
    // Names are unique, so the new category can be found by name and picked straight away.
    const wanted = newCategoryName.trim().toLowerCase()
    const created = useBudgetStore
      .getState()
      .categories.find((c) => c.name.trim().toLowerCase() === wanted)
    if (created) {
      setCategoryId(created.id)
      setUnallocated(false)
    }
    closeNewCategory()
    touch()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    save(false)
  }

  // After these two refusals the user can still record the spending as unallocated.
  const canOverride = error?.code === 'NO_SHARE_OR_BALANCE' || error?.code === 'BUCKET_ARCHIVED'

  return (
    <Card>
      <h2 className="text-xl">{editing ? 'Edit expense' : 'Log an expense'}</h2>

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
                    // A new category brings its own bucket.
                    if (c.id !== categoryId) setUnallocated(false)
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
          {addingCategory ? (
            // Not a nested form: Enter here adds the category and leaves the expense alone.
            <div className="mt-3 space-y-3 rounded-lg border border-line p-3">
              <div>
                <label htmlFor="new-category-name" className="block text-sm font-medium">
                  New category
                </label>
                <input
                  id="new-category-name"
                  autoFocus
                  autoComplete="off"
                  maxLength={MAX_CATEGORY_NAME_LENGTH + 10}
                  placeholder="e.g. Gym"
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value)
                    setCategoryError(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      createCategory()
                    }
                    if (e.key === 'Escape') closeNewCategory()
                  }}
                  className={`mt-1 ${inputClass}`}
                />
              </div>
              <div>
                <label htmlFor="new-category-bucket" className="block text-sm font-medium">
                  Bucket
                </label>
                <select
                  id="new-category-bucket"
                  value={newCategoryBucket}
                  onChange={(e) => {
                    setNewCategoryBucket(e.target.value)
                    setCategoryError(null)
                  }}
                  className={`mt-1 ${inputClass}`}
                >
                  <option value="" disabled>
                    Choose a bucket
                  </option>
                  {activeBuckets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                  <option value={NO_BUCKET}>No bucket (unallocated)</option>
                </select>
              </div>
              {categoryError && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {categoryErrorMessage(categoryError)}
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  disabled={newCategoryBucket === ''}
                  onClick={createCategory}
                >
                  Add category
                </Button>
                <Button variant="secondary" onClick={closeNewCategory}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="mt-3 text-sm underline text-green-600 dark:text-green-400"
              onClick={() => setAddingCategory(true)}
            >
              + New category
            </button>
          )}
          {destination && (
            <p className="mt-2 text-sm text-muted">
              Goes to: {destination}
              {unallocated && targetBucket && (
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => {
                    setUnallocated(false)
                    touch()
                  }}
                >
                  Use {targetBucket.name} instead
                </button>
              )}
            </p>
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

        <div className="flex gap-3">
          <Button variant="primary" type="submit" disabled={!canSave}>
            {editing ? 'Save changes' : 'Add expense'}
          </Button>
          {editing && (
            <Button variant="secondary" onClick={onDone}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  )
}