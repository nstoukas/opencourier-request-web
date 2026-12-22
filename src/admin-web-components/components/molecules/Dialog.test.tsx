import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './Dialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../atoms/AlertDialog'

// Row 307: dialogs keep 16px margin on each side on a phone (`w-[calc(100%-2rem)]`), even when a
// caller passes `max-w-lg` (which would drop `max-w-[calc(100%-2rem)]` through tailwind-merge).
describe('Dialog and AlertDialog phone margin and new look (row 307)', () => {
  it('Dialog keeps its 16px margin on a phone by default and rounds corners at all widths', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit delivery</DialogTitle>
            <DialogDescription>Change the delivery details.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button">Save</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Edit delivery' })
    expect(dialog).toHaveClass('w-[calc(100%-2rem)]', 'max-w-3xl', 'rounded-lg', 'shadow-lg')
    expect(dialog).not.toHaveClass('w-full')
    expect(dialog).not.toHaveClass('md:w-full')

    // Overlay uses the design token `bg-overlay`.
    const overlay = document.querySelector('[data-state="open"].bg-overlay')
    expect(overlay).toBeInTheDocument()
  })

  it('Dialog keeps its 16px phone margin even when a caller passes max-w-lg', () => {
    render(
      <Dialog open>
        <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
            <DialogDescription>Update the customer details.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Edit customer' })
    expect(dialog).toHaveClass('w-[calc(100%-2rem)]', 'max-w-lg')
    expect(dialog).not.toHaveClass('max-w-3xl')
    expect(dialog).not.toHaveClass('w-full')
    expect(dialog).not.toHaveClass('md:w-full')
  })

  it('AlertDialog keeps its 16px phone margin by default and when a caller passes max-w-md, and AlertDialogCancel uses border-border-strong', () => {
    const { rerender } = render(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this delivery?</AlertDialogTitle>
            <AlertDialogDescription>The delivery will stop.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep delivery</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    )

    const alertDialog = screen.getByRole('alertdialog', { name: 'Cancel this delivery?' })
    expect(alertDialog).toHaveClass('w-[calc(100%-2rem)]', 'max-w-lg', 'rounded-lg', 'shadow-lg')
    expect(alertDialog).not.toHaveClass('w-full')

    // AlertDialogCancel renders an outline button -> border-border-strong, never border-input.
    const cancelBtn = screen.getByRole('button', { name: 'Keep delivery' })
    expect(cancelBtn).toHaveClass('border-border-strong')
    expect(cancelBtn).not.toHaveClass('border-input')

    // Passing a different max-w-* keeps w-[calc(100%-2rem)].
    rerender(
      <AlertDialog open>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this delivery?</AlertDialogTitle>
            <AlertDialogDescription>The delivery will stop.</AlertDialogDescription>
          </AlertDialogHeader>
        </AlertDialogContent>
      </AlertDialog>,
    )

    const narrower = screen.getByRole('alertdialog', { name: 'Cancel this delivery?' })
    expect(narrower).toHaveClass('w-[calc(100%-2rem)]', 'max-w-md')
    expect(narrower).not.toHaveClass('max-w-lg')
    expect(narrower).not.toHaveClass('w-full')
  })
})
