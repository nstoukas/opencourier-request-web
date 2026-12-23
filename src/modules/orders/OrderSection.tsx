import type { ReactNode } from 'react'

/** One part of an order's page: its title and what stands under it. */
export function OrderSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    // min-w-0 and break-words: a long name or note breaks instead of widening the page on a phone.
    <section className="min-w-0 space-y-2 break-words">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}
