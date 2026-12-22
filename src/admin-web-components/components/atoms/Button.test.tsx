import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'

// Row 307 / spec 0082: web control heights (36px default, 32px sm, 40px lg, 48px xl, 100px offer),
// outline edge on border-strong (never input), and one shared focus ring across every variant, destructive included.
describe('Button design foundation (row 307, spec 0082)', () => {
  const FOCUS_RING_CLASSES = [
    'focus-visible:border-ring',
    'focus-visible:outline-none',
    'focus-visible:ring-[3px]',
    'focus-visible:ring-ring/50',
  ]

  it('uses border-border-strong (never border-input) for the outline variant', () => {
    render(<Button variant="outline">Cancel</Button>)
    const button = screen.getByRole('button', { name: 'Cancel' })

    expect(button).toHaveClass('border', 'border-border-strong', 'bg-background', 'text-foreground', 'shadow-sm')
    expect(button).not.toHaveClass('border-input')
  })

  it('keeps the exact same focus ring on a destructive button as on every other button', () => {
    const variants = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'success', 'warning'] as const
    render(
      <div>
        {variants.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
      </div>,
    )

    const destructiveButton = screen.getByRole('button', { name: 'destructive' })
    expect(destructiveButton).toHaveClass('bg-destructive', 'text-destructive-foreground')
    expect(destructiveButton).toHaveClass(...FOCUS_RING_CLASSES)

    // No destructive-tinted focus ring or focus border overrides the shared ink ring.
    const destructiveClasses = destructiveButton.className.split(/\s+/)
    expect(destructiveClasses.filter((cls) => cls.startsWith('focus-visible:') && cls.includes('destructive'))).toEqual([])

    // Compare focus-visible:* classes verbatim against default and outline buttons.
    const focusClassesOf = (el: HTMLElement) =>
      el.className
        .split(/\s+/)
        .filter((cls) => cls.startsWith('focus-visible:'))
        .sort()

    for (const variant of variants) {
      const btn = screen.getByRole('button', { name: variant })
      expect(btn).toHaveClass(...FOCUS_RING_CLASSES)
      expect(focusClassesOf(btn)).toEqual(focusClassesOf(destructiveButton))
    }
  })

  it('matches the new design control sizes (default 36px, sm 32px, lg 40px, icon 36px, xl 48px, offer 100px)', () => {
    render(
      <div>
        <Button>Default</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Icon" />
        <Button size="xl">Extra large</Button>
        <Button size="offer">Accept</Button>
        <Button size="icon-xl" aria-label="Icon XL" />
      </div>,
    )

    expect(screen.getByRole('button', { name: 'Default' })).toHaveClass('h-9', 'px-4')
    expect(screen.getByRole('button', { name: 'Default' })).not.toHaveClass('h-10')
    expect(screen.getByRole('button', { name: 'Small' })).toHaveClass('h-8', 'px-3')
    expect(screen.getByRole('button', { name: 'Large' })).toHaveClass('h-10', 'px-6')
    expect(screen.getByRole('button', { name: 'Icon' })).toHaveClass('h-9', 'w-9')
    expect(screen.getByRole('button', { name: 'Extra large' })).toHaveClass('h-12', 'text-base', 'font-semibold')
    expect(screen.getByRole('button', { name: 'Accept' })).toHaveClass('h-offer', 'rounded-xl', 'text-base', 'font-semibold')
    expect(screen.getByRole('button', { name: 'Icon XL' })).toHaveClass('size-12')
  })

  it('keeps transparent 1px border on filled buttons and ink text on warning buttons', () => {
    render(
      <div>
        <Button>Save</Button>
        <Button variant="warning">Confirm last call</Button>
        <Button disabled>Disabled</Button>
      </div>,
    )

    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('border', 'border-transparent', 'active:scale-[.98]')
    expect(screen.getByRole('button', { name: 'Confirm last call' })).toHaveClass(
      'bg-warning',
      'text-warning-foreground',
    )
    expect(screen.getByRole('button', { name: 'Disabled' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Disabled' })).toHaveClass('disabled:opacity-50', 'disabled:pointer-events-none')
  })
})
