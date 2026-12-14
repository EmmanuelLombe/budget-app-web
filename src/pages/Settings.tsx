import ThemeToggle from '../components/ThemeToggle'

export default function Settings() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-medium tracking-tight">Settings</h1>

      <section className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-card p-5">
        <div>
          <p className="font-medium">Appearance</p>
          <p className="text-sm text-muted">Choose a light or dark theme.</p>
        </div>
        <ThemeToggle />
      </section>
    </div>
  )
}