import { useState } from 'react'
import ExpenseForm from '../features/expenses/ExpenseForm'
import ExpenseList from '../features/expenses/expensesList'
import type { Transaction } from '../lib/types'

export default function Transactions() {
  const [editing, setEditing] = useState<Transaction | null>(null)

  function startEdit(transaction: Transaction) {
    setEditing(transaction)
    // The form is above the list, so bring it into view.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Transactions</h1>
      {/* The key resets the form whenever a different expense is picked. */}
      <ExpenseForm
        key={editing?.id ?? 'new'}
        editing={editing ?? undefined}
        onDone={() => setEditing(null)}
      />
      <ExpenseList onEdit={startEdit} />
    </div>
  )
}