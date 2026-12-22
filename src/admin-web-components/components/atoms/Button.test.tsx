import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'

// Row 307 / spec 0082 / decision 307.2:
// - Text button sizes use smallest heights (min-h-9 default, min-h-8 sm, min-h-10 lg) with no fixed h-<n>
//   so a long Greek label can wrap onto two lines without spilling out.
// - Icon buttons stay fixed squares (h-9 w-9, size-12) and touch sizes keep fixed heights (h-12 xl, h-offer offer).
// - Outline edge uses border-strong (never input), and one shared focus ring applies across every variant.
describe('Button design foundation (row 307, spec 0082)', () => {
  const FOCUS_RING_CLASSES = [
    'focus-visible:border-ring',
    'focus-visible:outline-none',
    'focus-visible:ring-[3px]',
    'focus-visible:ring-ring/50',
  ]

  // Returns any fixed Tailwind height classes (such as h-9, h-8, h-10, h-12) on an element.
  const fixedHeightClasses = (el: HTMLElement) => el.className.split(/\s+/).filter((cls) => /^h-/.test(cls))

  // Returns any Tailwind min-height classes (such as min-h-9, min-h-0) on an element.
  const minHeightClasses = (el: HTMLElement) => el.className.split(/\s+/).filter((cls) => /^min-h-/.test(cls))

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

  it('gives default, sm, and lg a smallest height (min-h-9, min-h-8, min-h-10) and no fixed h-<n> class', () => {
    render(
      <div>
        <Button>Default</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="xl">Extra large</Button>
        <Button size="offer">Accept</Button>
      </div>,
    )

    const defaultBtn = screen.getByRole('button', { name: 'Default' })
    expect(defaultBtn).toHaveClass('min-h-9', 'px-4', 'py-1.5')
    expect(fixedHeightClasses(defaultBtn)).toEqual([])

    const smBtn = screen.getByRole('button', { name: 'Small' })
    expect(smBtn).toHaveClass('min-h-8', 'px-3', 'py-1')
    expect(fixedHeightClasses(smBtn)).toEqual([])

    const lgBtn = screen.getByRole('button', { name: 'Large' })
    expect(lgBtn).toHaveClass('min-h-10', 'px-6', 'py-2')
    expect(fixedHeightClasses(lgBtn)).toEqual([])

    // Touch sizes keep their fixed heights.
    expect(screen.getByRole('button', { name: 'Extra large' })).toHaveClass('h-12', 'text-base', 'font-semibold')
    expect(screen.getByRole('button', { name: 'Accept' })).toHaveClass('h-offer', 'rounded-xl', 'text-base', 'font-semibold')
  })

  it('lets a caller set a fixed height with h-12 and clear the minimum with min-h-0', () => {
    render(
      <div>
        <Button className="h-12">Default 48px</Button>
        <Button size="sm" className="h-12">Small 48px</Button>
        <Button size="lg" className="h-12">Large 48px</Button>
        <Button variant="link" className="min-h-0 p-0">Inline link</Button>
      </div>,
    )

    // Caller's h-12 sets the fixed height without any conflicting h-<n> from the size variant.
    for (const label of ['Default 48px', 'Small 48px', 'Large 48px']) {
      const btn = screen.getByRole('button', { name: label })
      expect(btn).toHaveClass('h-12')
      expect(fixedHeightClasses(btn)).toEqual(['h-12'])
    }

    // Inline link buttons drop min-h-9 through tailwind-merge when given min-h-0 and keep no fixed height.
    const inlineLink = screen.getByRole('button', { name: 'Inline link' })
    expect(inlineLink).toHaveClass('min-h-0')
    expect(inlineLink).not.toHaveClass('min-h-9')
    expect(fixedHeightClasses(inlineLink)).toEqual([])
  })

  it('keeps icon buttons as fixed squares without a min-h-* class', () => {
    render(
      <div>
        <Button size="icon" aria-label="Icon" />
        <Button size="icon-xl" aria-label="Icon XL" />
      </div>,
    )

    const iconBtn = screen.getByRole('button', { name: 'Icon' })
    expect(iconBtn).toHaveClass('h-9', 'w-9')
    expect(minHeightClasses(iconBtn)).toEqual([])

    const iconXlBtn = screen.getByRole('button', { name: 'Icon XL' })
    expect(iconXlBtn).toHaveClass('size-12')
    expect(minHeightClasses(iconXlBtn)).toEqual([])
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
