import { Phone } from '@phosphor-icons/react'

/** A phone number that calls when tapped. */
export function PhoneLink({ number }: { number: string }) {
  return (
    <a
      // The spaces are for reading. A phone dials the number without them.
      href={`tel:${number.replace(/\s+/g, '')}`}
      className="inline-flex min-h-12 items-center gap-2 underline underline-offset-2"
    >
      <Phone className="size-5 shrink-0" />
      {number}
    </a>
  )
}
