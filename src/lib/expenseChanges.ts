import type { ExpenseError } from './expenses'
import type { Transaction } from './types'

export type TransactionsChange = { transactions: Transaction[] } | { error: ExpenseError }

/** Removes one transaction. The screen keeps the removed row so it can offer undo. */
export function deleteTransaction(transactions: Transaction[], id: string): TransactionsChange {
  if (!transactions.some((t) => t.id === id)) return { error: { code: 'NOT_FOUND' } }
  return { transactions: transactions.filter((t) => t.id !== id) }
}

/** Puts a deleted transaction back exactly as it was (same id, same createdAt).
 *  The bucket rule is not checked again: the expense was valid when it was logged,
 *  and undo should simply reverse the delete. */
export function restoreTransaction(
  transactions: Transaction[],
  transaction: Transaction,
): TransactionsChange {
  if (transactions.some((t) => t.id === transaction.id)) {
    return { error: { code: 'ALREADY_EXISTS' } }
  }
  return { transactions: [...transactions, transaction] }
}