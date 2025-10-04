import React, { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import TokenGuard from './components/TokenGuard'
import routes from '../routes'

export default function App() {
  const { i18n } = useTranslation()

  useEffect(() => {
    // Set direction based on language
    const direction = i18n.language === 'fa' ? 'rtl' : 'ltr'
    document.documentElement.dir = direction
    document.documentElement.lang = i18n.language
  }, [i18n.language])

  return (
    <TokenGuard>
      <RouterProvider router={routes}/>
    </TokenGuard>
  )
}