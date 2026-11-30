import ExpenseForm from '../features/expenses/ExpenseForm'
import RecentExpenses from '../features/expenses/RecentExpenses'

export default function Transactions() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Transactions</h1>
      <ExpenseForm />
      <RecentExpenses />
    </div>
  )
}