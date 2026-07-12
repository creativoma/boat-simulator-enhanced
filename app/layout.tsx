import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Boat Simulator Enhanced',
  description: 'A 3D sailing simulator built with Next.js and Three.js',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
