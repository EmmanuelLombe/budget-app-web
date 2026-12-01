import { useMemo, useState, type FormEvent } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { categoryErrorMessage } from '../../lib/categoryMessages'
import {
  MAX_CATEGORY_NAME_LENGTH,
  countCategoryUse,
  type CategoryError,
} from '../../lib/categoryRules'
import { useBudgetStore } from '../../store/useBudgetStore'

/** The select value for "no bucket". An empty value means nothing is chosen yet. */
const NO_BUCKET = '__none__'

const smallButton = 'rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-40'
const fieldClass =
  'w-full rounded-lg border border-black/15 bg-transparent px-3 py-2 dark:border-white/20'

export default function CategoryManager() {
  const categories = useBudgetStore((s) => s.categories)
  const buckets = useBudgetStore((s) => s.buckets)
  const transactions = useBudgetStore((s) => s.transactions)
  const addCategory = useBudgetStore((s) => s.addCategory)
  const renameCategory = useBudgetStore((s) => s.renameCategory)
  const setCategoryBucket = useBudgetStore((s) => s.setCategoryBucket)
  const deleteCategory = useBudgetStore((s) => s.deleteCategory)

  const activeBuckets = useMemo(
    () => buckets.filter((b) => !b.archivedAt).sort((a, b) => a.sortOrder - b.sortOrder),
    [buckets],
  )

  const [name, setName] = useState('')
  const [newBucket, setNewBucket] = useState('') // '' = not chosen yet
  const [error, setError] = useState<string | null>(null)

  // At most one row is in a special mode at a time.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [moveTo, setMoveTo] = useState('') // '' = not chosen yet

  const toMessage = (e: CategoryError | null) => (e ? categoryErrorMessage(e) : null)
  const toBucketId = (value: string) => (value === NO_BUCKET ? null : value)

  function handleAdd(event: FormEvent) {
    event.preventDefault()
    if (newBucket === '') return
    const result = addCategory(name, toBucketId(newBucket))
    if (result) {
      setError(categoryErrorMessage(result))
      return
    }
    setName('')
    setNewBucket('')
    setError(null)
  }

  function startRename(id: string, currentName: string) {
    setDeletingId(null)
    setEditingId(id)
    setDraftName(currentName)
    setError(null)
  }

  function cancelRename() {
    setEditingId(null)
    setError(null)
  }

  function handleRename(event: FormEvent) {
    event.preventDefault()
    if (editingId === null) return
    const result = renameCategory(editingId, draftName)
    if (result) {
      setError(categoryErrorMessage(result))
      return // stay in edit mode so the typed name is not lost
    }
    setEditingId(null)
    setError(null)
  }

  function handleBucketChange(id: string, value: string) {
    setError(toMessage(setCategoryBucket(id, toBucketId(value))))
  }

  function startDelete(id: string) {
    setEditingId(null)
    setDeletingId(id)
    setMoveTo('')
    setError(null)
  }

  function cancelDelete() {
    setDeletingId(null)
    setError(null)
  }

  function handleDelete(id: string, inUse: boolean) {
    const result = deleteCategory(id, inUse ? moveTo : null)
    if (result) {
      setError(categoryErrorMessage(result))
      return // keep the confirmation open so the choice is not lost
    }
    setDeletingId(null)
    setError(null)
  }

  return (
    <Card>
      <h2 className="text-xl">Manage categories</h2>
      <p className="mt-1 text-sm text-muted">
        Each category sends its expenses to one bucket. Changing a category’s bucket only
        affects expenses you log from now on; existing ones keep the bucket they were saved
        with.
      </p>

      <ul className="mt-6 divide-y divide-line">
        {categories.map((c) => {
          const uses = deletingId === c.id ? countCategoryUse(transactions, c.id) : 0
          return (
            <li key={c.id} className="py-3 first:pt-0 last:pb-0">
              {editingId === c.id ? (
                <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    maxLength={MAX_CATEGORY_NAME_LENGTH + 10}
                    onChange={(e) => {
                      setDraftName(e.target.value)
                      setError(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') cancelRename()
                    }}
                    aria-label={`New name for ${c.name}`}
                    autoFocus
                    className="min-w-0 flex-1 basis-40 rounded-lg border bg-transparent px-3 py-2"
                  />
                  <Button variant="primary" type="submit">
                    Save
                  </Button>
                  <Button variant="secondary" onClick={cancelRename}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <span className="min-w-0 break-words sm:flex-1">{c.name}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Bucket for ${c.name}`}
                      value={c.bucketId ?? NO_BUCKET}
                      onChange={(e) => handleBucketChange(c.id, e.target.value)}
                      className="rounded-lg border border-black/15 bg-transparent px-3 py-2 text-sm dark:border-white/20"
                    >
                      <option value={NO_BUCKET}>No bucket (unallocated)</option>
                      {/* A bucket archived since stays visible so the select shows the truth. */}
                      {c.bucketId !== null &&
                        !activeBuckets.some((b) => b.id === c.bucketId) && (
                          <option value={c.bucketId} disabled>
                            {buckets.find((b) => b.id === c.bucketId)?.name ?? 'Unknown bucket'}{' '}
                            (archived)
                          </option>
                        )}
                      {activeBuckets.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={smallButton}
                      aria-label={`Rename ${c.name}`}
                      onClick={() => startRename(c.id, c.name)}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className={smallButton}
                      aria-label={`Delete ${c.name}`}
                      disabled={categories.length === 1}
                      onClick={() => startDelete(c.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}

              {deletingId === c.id && (
                <div
                  role="group"
                  aria-label={`Confirm deleting ${c.name}`}
                  className="mt-3 text-sm"
                >
                  {uses > 0 ? (
                    <>
                      <p className="text-muted">
                        {uses} {uses === 1 ? 'expense uses' : 'expenses use'} {c.name}.
                        Deleting it moves {uses === 1 ? 'that expense' : 'them'} to the
                        category you choose. {uses === 1 ? 'It keeps' : 'They keep'} the bucket
                        saved with {uses === 1 ? 'it' : 'them'}, but lose the {c.name} label.
                        This can’t be undone.
                      </p>
                      <label htmlFor="move-expenses-to" className="mt-3 block text-muted">
                        Move {uses === 1 ? 'it' : 'them'} to
                      </label>
                      <select
                        id="move-expenses-to"
                        value={moveTo}
                        onChange={(e) => {
                          setMoveTo(e.target.value)
                          setError(null)
                        }}
                        className={`mt-1 ${fieldClass}`}
                      >
                        <option value="" disabled>
                          Choose a category
                        </option>
                        {categories
                          .filter((other) => other.id !== c.id)
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              {other.name}
                            </option>
                          ))}
                      </select>
                    </>
                  ) : (
                    <p className="text-muted">
                      Delete {c.name}? No expenses use it. This can’t be undone.
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      disabled={uses > 0 && moveTo === ''}
                      onClick={() => handleDelete(c.id, uses > 0)}
                    >
                      {uses > 0 ? 'Delete and move' : 'Yes, delete'}
                    </Button>
                    <Button variant="secondary" onClick={cancelDelete}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <form onSubmit={handleAdd} className="mt-6 space-y-3">
        <div>
          <label htmlFor="new-category" className="block text-sm text-muted">
            New category
          </label>
          <input
            id="new-category"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            placeholder="e.g. Gym"
            className={`mt-1 ${fieldClass}`}
          />
        </div>
        <div>
          <label htmlFor="new-category-bucket" className="block text-sm text-muted">
            Bucket
          </label>
          <select
            id="new-category-bucket"
            value={newBucket}
            onChange={(e) => {
              setNewBucket(e.target.value)
              setError(null)
            }}
            className={`mt-1 ${fieldClass}`}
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
        <Button variant="primary" type="submit" disabled={newBucket === ''}>
          Add category
        </Button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </Card>
  )
}