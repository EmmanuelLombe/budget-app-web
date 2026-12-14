// import { useEffect, useState } from 'react'

// function getInitialTheme(): 'light' | 'dark' {
//   const saved = localStorage.getItem('theme')
//   if (saved === 'light' || saved === 'dark') return saved
//   return window.matchMedia('(prefers-color-scheme: dark)').matches
//     ? 'dark'
//     : 'light'
// }

// export default function ThemeToggle() {
//   const [theme, setTheme] = useState(getInitialTheme)

//   useEffect(() => {
//     document.documentElement.classList.toggle('dark', theme === 'dark')
//     localStorage.setItem('theme', theme)
//   }, [theme])

//   return (
//     <button
//       onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
//       className="rounded-full border border-line bg-card px-4 py-2 text-sm"
//     >
//       {theme === 'dark' ? 'Light mode' : 'Dark mode'}
//     </button>
//   )
// }

import { useState } from 'react'
import { applyTheme, getInitialTheme, saveTheme, type Theme } from '../theme/theme'

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
    saveTheme(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-full border border-line bg-card px-4 py-2 text-sm"
    >
      {theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
    </button>
  )
}