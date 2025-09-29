import React from 'react'
import { RouterProvider } from 'react-router-dom'
import TokenGuard from './components/TokenGuard'
import routes from '../routes'

export default function App() {
  return (
    <TokenGuard>
      <RouterProvider router={routes}/>
    </TokenGuard>
  )
}