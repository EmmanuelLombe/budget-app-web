import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type {
  Bucket,
  Category,
  ISODate,
  Income,
  SplitShare,
  SplitSnapshot,
  Transaction,
} from '../lib/types'
import {
  validateIncomeInput,
  type IncomeError,
  type IncomeInput,
} from '../lib/incomes'
import {
  editExpense,
  logExpense,
  type ExpenseError,
  type ExpenseInput,
} from '../lib/expenses'
import { deleteTransaction, restoreTransaction } from '../lib/expenseChanges'
import { periodForDate } from '../lib/periods'
import {
  splitInForce,
  upsertSnapshot,
  validateShares,
  type SplitError,
} from '../lib/split'
import * as rules from '../lib/buckets'
import * as categoryRules from '../lib/categoryRules'
import type { BucketError, MoveDirection } from '../lib/buckets'
import type { CategoryError } from '../lib/categoryRules'
import { todayISO } from '../lib/dates'
import {
  buckets,
  categories,
  incomes,
  splitSnapshots,
  transactions,
} from '../data/seed'

interface BudgetData {
  buckets: Bucket[]
  categories: Category[]
  splitSnapshots: SplitSnapshot[]
  incomes: Income[]
  transactions: Transaction[]
}

interface BudgetActions {
  /** Saves a new default split from the given date. Returns an error, or null on success. */
  saveSplit: (shares: SplitShare[], effectiveFrom: ISODate) => SplitError | null
  addIncome: (input: IncomeInput) => IncomeError | null
  /** Replaces the editable fields of an income. Leaving allocation out removes a custom split. */
  updateIncome: (id: string, input: IncomeInput) => IncomeError | null
  deleteIncome: (id: string) => void
  /** Logs an expense. The bucket comes from the category. Returns an error, or null on success.
   *  Turn the error into text with expenseErrorMessage. */
  addExpense: (input: ExpenseInput) => ExpenseError | null
  /** Changes a saved expense, keeping its id and createdAt. Returns an error, or null on success. */
  updateExpense: (id: string, input: ExpenseInput) => ExpenseError | null
  /** Deletes an expense. The screen keeps the removed row so it can offer undo. */
  deleteExpense: (id: string) => ExpenseError | null
  /** Puts a deleted expense back exactly as it was (same id and createdAt). */
  restoreExpense: (transaction: Transaction) => ExpenseError | null
  /** Category actions return an error ({ code }), or null on success.
   *  Turn the error into text with categoryErrorMessage.
   *  bucketId null means the category has no bucket (its expenses are unallocated). */
  addCategory: (name: string, bucketId: string | null) => CategoryError | null
  renameCategory: (id: string, name: string) => CategoryError | null
  /** Deletes a category. If expenses use it, moveToId says where they go (they keep their bucket). */
  deleteCategory: (id: string, moveToId: string | null) => CategoryError | null
  /** Only expenses logged from now on use the new bucket; existing ones keep theirs. */
  setCategoryBucket: (id: string, bucketId: string | null) => CategoryError | null
  /** Bucket actions return an error ({ code }), or null on success.
   *  Turn the error into text with bucketErrorMessage. */
  addBucket: (name: string) => BucketError | null
  renameBucket: (id: string, name: string) => BucketError | null
  archiveBucket: (id: string) => BucketError | null
  restoreBucket: (id: string) => BucketError | null
  moveBucket: (id: string, direction: MoveDirection) => BucketError | null
  resetToDemo: () => void
}

type BudgetStore = BudgetData & BudgetActions

/** A fresh copy of the demo data. A function, so each call gives new arrays. */
function demoData(): BudgetData {
  return {
    buckets: [...buckets],
    categories: [...categories],
    splitSnapshots: [...splitSnapshots],
    incomes: [...incomes],
    transactions: [...transactions],
  }
}

/** An empty label counts as no label. */
function cleanLabel(label: string | undefined): string | undefined {
  const trimmed = label?.trim()
  return trimmed ? trimmed : undefined
}

/** The shares of the split in force today. No split yet means no bucket has a share. */
function sharesToday(snapshots: SplitSnapshot[]): SplitShare[] {
  try {
    return splitInForce(snapshots, todayISO()).shares
  } catch {
    return []
  }
}

export const useBudgetStore = create<BudgetStore>()(
  persist(
    (set, get) => ({
      ...demoData(),

      saveSplit: (shares, effectiveFrom) => {
        const error = validateShares(shares)
        if (error) return error
        set((state) => ({
          splitSnapshots: upsertSnapshot(state.splitSnapshots, {
            effectiveFrom,
            shares,
          }),
        }))
        return null
      },

      addIncome: (input) => {
        const error = validateIncomeInput(input)
        if (error) return error
        const income: Income = {
          id: crypto.randomUUID(),
          periodId: periodForDate(input.receivedAt).id,
          amountCents: input.amountCents,
          receivedAt: input.receivedAt,
          createdAt: new Date().toISOString(),
          label: cleanLabel(input.label),
          allocation: input.allocation,
        }
        set((state) => ({ incomes: [...state.incomes, income] }))
        return null
      },

      updateIncome: (id, input) => {
        const existing = get().incomes.find((i) => i.id === id)
        if (!existing) return { code: 'NOT_FOUND' }
        const error = validateIncomeInput(input)
        if (error) return error
        const updated: Income = {
          id: existing.id,
          createdAt: existing.createdAt,
          periodId: periodForDate(input.receivedAt).id, // the date may have moved to another period
          amountCents: input.amountCents,
          receivedAt: input.receivedAt,
          label: cleanLabel(input.label),
          allocation: input.allocation,
        }
        set((state) => ({
          incomes: state.incomes.map((i) => (i.id === id ? updated : i)),
        }))
        return null
      },

      deleteIncome: (id) =>
        set((state) => ({ incomes: state.incomes.filter((i) => i.id !== id) })),

      addExpense: (input) => {
        const state = get()
        const result = logExpense(
          {
            buckets: state.buckets,
            categories: state.categories,
            incomes: state.incomes,
            transactions: state.transactions,
            snapshots: state.splitSnapshots,
          },
          input,
          crypto.randomUUID(),
          new Date().toISOString(),
        )
        if ('error' in result) return result.error
        set({ transactions: [...state.transactions, result.transaction] })
        return null
      },

      updateExpense: (id, input) => {
        const state = get()
        const result = editExpense(
          {
            buckets: state.buckets,
            categories: state.categories,
            incomes: state.incomes,
            transactions: state.transactions,
            snapshots: state.splitSnapshots,
          },
          id,
          input,
        )
        if ('error' in result) return result.error
        set({
          transactions: state.transactions.map((t) => (t.id === id ? result.transaction : t)),
        })
        return null
      },

      deleteExpense: (id) => {
        const result = deleteTransaction(get().transactions, id)
        if ('error' in result) return result.error
        set({ transactions: result.transactions })
        return null
      },

      restoreExpense: (transaction) => {
        const result = restoreTransaction(get().transactions, transaction)
        if ('error' in result) return result.error
        set({ transactions: result.transactions })
        return null
      },

      addCategory: (name, bucketId) => {
        const state = get()
        const result = categoryRules.addCategory(
          state.categories,
          state.buckets,
          name,
          bucketId,
          crypto.randomUUID(),
        )
        if ('error' in result) return result.error
        set({ categories: result.categories })
        return null
      },

      renameCategory: (id, name) => {
        const result = categoryRules.renameCategory(get().categories, id, name)
        if ('error' in result) return result.error
        set({ categories: result.categories })
        return null
      },

      deleteCategory: (id, moveToId) => {
        const state = get()
        const result = categoryRules.deleteCategory(
          state.categories,
          state.transactions,
          id,
          moveToId,
        )
        if ('error' in result) return result.error
        // One set() so no screen ever sees expenses pointing at a category that is gone.
        set({ categories: result.categories, transactions: result.transactions })
        return null
      },

      setCategoryBucket: (id, bucketId) => {
        const state = get()
        const result = categoryRules.setCategoryBucket(
          state.categories,
          state.buckets,
          id,
          bucketId,
        )
        if ('error' in result) return result.error
        set({ categories: result.categories })
        return null
      },

      addBucket: (name) => {
        const result = rules.addBucket(get().buckets, name, crypto.randomUUID())
        if ('error' in result) return result.error
        set({ buckets: result.buckets })
        return null
      },

      renameBucket: (id, name) => {
        const result = rules.renameBucket(get().buckets, id, name)
        if ('error' in result) return result.error
        set({ buckets: result.buckets })
        return null
      },

      archiveBucket: (id) => {
        const state = get()
        const result = rules.archiveBucket(
          state.buckets,
          id,
          sharesToday(state.splitSnapshots),
          new Date().toISOString(),
        )
        if ('error' in result) return result.error
        // One set() so no screen ever sees buckets and categories out of step.
        set({
          buckets: result.buckets,
          categories: rules.detachCategories(state.categories, id),
        })
        return null
      },

      restoreBucket: (id) => {
        const result = rules.restoreBucket(get().buckets, id)
        if ('error' in result) return result.error
        set({ buckets: result.buckets })
        return null
      },

      moveBucket: (id, direction) => {
        const result = rules.moveBucket(get().buckets, id, direction)
        if ('error' in result) return result.error
        set({ buckets: result.buckets })
        return null
      },

      resetToDemo: () => set(demoData()),
    }),
    {
      name: 'budget-app-data',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Save only the data, not the action functions.
      partialize: (state) => ({
        buckets: state.buckets,
        categories: state.categories,
        splitSnapshots: state.splitSnapshots,
        incomes: state.incomes,
        transactions: state.transactions,
      }),
    },
  ),
)