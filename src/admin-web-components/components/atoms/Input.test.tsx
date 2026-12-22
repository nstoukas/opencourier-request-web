import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { Input } from './Input'
import { Textarea } from './Teaxtarea'
import { Checkbox } from './Checkbox'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '../molecules/Form'

// Row 307 / spec 0082: fields and ticks use the darker `input` edge (never `border-strong`),
// an invalid field gets the destructive red edge and turns back to ink (`ring`) while focused,
// and standard web fields are 36px high with 16px text on phones and 14px from 768px up.
describe('Input, Textarea and Checkbox design foundation (row 307, spec 0082)', () => {
  it('Input uses border-input (never border-border-strong), h-9 default, and 16px on phones / 14px on md+', () => {
    render(<Input aria-label="Customer name" />)
    const input = screen.getByRole('textbox', { name: 'Customer name' })

    expect(input).toHaveClass('h-9', 'rounded-md', 'border', 'border-input', 'shadow-sm', 'text-base', 'md:text-sm')
    expect(input).not.toHaveClass('border-border-strong')
    expect(input).not.toHaveClass('h-10')
  })

  it('Input shows the red edge when invalid and switches to the ink edge while focused', () => {
    render(<Input aria-label="Phone" aria-invalid="true" />)
    const input = screen.getByRole('textbox', { name: 'Phone' })

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveClass(
      'aria-[invalid=true]:border-destructive',
      'focus-visible:aria-[invalid=true]:border-ring',
      'focus-visible:border-ring',
      'focus-visible:outline-none',
      'focus-visible:ring-[3px]',
      'focus-visible:ring-ring/50',
    )
    // Focus halo stays ink (ring), never red.
    const classes = input.className.split(/\s+/)
    expect(classes.filter((cls) => cls.includes('ring-destructive'))).toEqual([])
  })

  it('Textarea uses border-input, red edge in error and ink edge while focused', () => {
    render(<Textarea aria-label="Rider note" aria-invalid="true" />)
    const textarea = screen.getByRole('textbox', { name: 'Rider note' })

    expect(textarea).toHaveClass(
      'min-h-16',
      'rounded-md',
      'border',
      'border-input',
      'shadow-sm',
      'text-base',
      'md:text-sm',
      'aria-[invalid=true]:border-destructive',
      'focus-visible:aria-[invalid=true]:border-ring',
      'focus-visible:border-ring',
      'focus-visible:ring-[3px]',
      'focus-visible:ring-ring/50',
    )
    expect(textarea).not.toHaveClass('border-border-strong')
    const classes = textarea.className.split(/\s+/)
    expect(classes.filter((cls) => cls.includes('ring-destructive'))).toEqual([])
  })

  it('passes h-12 and md:text-base cleanly through tailwind-merge so h-9 and md:text-sm are dropped', () => {
    render(<Input aria-label="Order total" className="h-12 text-base md:text-base" />)
    const input = screen.getByRole('textbox', { name: 'Order total' })

    expect(input).toHaveClass('h-12', 'text-base', 'md:text-base')
    expect(input).not.toHaveClass('h-9')
    expect(input).not.toHaveClass('md:text-sm')
  })

  it('Checkbox uses border-input (never border-border-strong) and the shared ink focus ring', () => {
    render(<Checkbox aria-label="Save customer" />)
    const checkbox = screen.getByRole('checkbox', { name: 'Save customer' })

    expect(checkbox).toHaveClass(
      'rounded-[4px]',
      'border',
      'border-input',
      'shadow-sm',
      'focus-visible:border-ring',
      'focus-visible:outline-none',
      'focus-visible:ring-[3px]',
      'focus-visible:ring-ring/50',
      'data-[state=checked]:border-primary',
      'data-[state=checked]:bg-primary',
    )
    expect(checkbox).not.toHaveClass('border-border-strong')
  })

  it('sets aria-invalid="true" on Input and Textarea inside FormControl when validation fails, and "false" when valid', async () => {
    function ErrorFormHarness() {
      const form = useForm({ defaultValues: { name: '', note: '', validField: 'ok' } })
      return (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(() => {})}>
            <FormField
              control={form.control}
              name="name"
              rules={{ required: 'Enter a name' }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              rules={{ required: 'Enter a note' }}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="validField"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Optional</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <button type="submit">Submit</button>
          </form>
        </Form>
      )
    }

    render(<ErrorFormHarness />)

    // Before submitting: no field is marked invalid.
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByLabelText('Note')).toHaveAttribute('aria-invalid', 'false')

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    const nameError = await screen.findByText('Enter a name')
    expect(nameError).toHaveClass('text-sm', 'text-destructive')
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Name')).toHaveClass(
      'aria-[invalid=true]:border-destructive',
      'focus-visible:aria-[invalid=true]:border-ring',
    )

    expect(screen.getByText('Enter a note')).toHaveClass('text-sm', 'text-destructive')
    expect(screen.getByLabelText('Note')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Note')).toHaveClass(
      'aria-[invalid=true]:border-destructive',
      'focus-visible:aria-[invalid=true]:border-ring',
    )

    // Valid field remains aria-invalid="false".
    expect(screen.getByLabelText('Optional')).toHaveAttribute('aria-invalid', 'false')
  })
})
