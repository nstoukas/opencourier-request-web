import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { DetailList } from './DetailList'

describe('DetailList (/src/admin-web-components/components/atoms/DetailList.tsx)', () => {
  it('renders label and value pairs', () => {
    render(
      <DetailList
        items={[
          { label: 'Customer', value: 'Nikou Kitchen' },
          { label: 'Phone', value: '+30 24210 12345' },
        ]}
      />
    )

    expect(screen.getByText('Customer')).toBeInTheDocument()
    expect(screen.getByText('Nikou Kitchen')).toBeInTheDocument()
    expect(screen.getByText('Phone')).toBeInTheDocument()
    expect(screen.getByText('+30 24210 12345')).toBeInTheDocument()
  })

  it('renders an em dash (—) for empty values (null, undefined, or empty string)', () => {
    const { container } = render(
      <DetailList
        items={[
          { label: 'Nullable', value: null },
          { label: 'Undefined', value: undefined },
          { label: 'EmptyString', value: '' },
        ]}
      />
    )

    const dds = container.querySelectorAll('dd')
    expect(dds).toHaveLength(3)
    dds.forEach((dd) => {
      expect(dd.textContent).toBe('—')
      expect(dd).toHaveClass('text-muted-foreground')
    })
  })

  it('applies font-mono class when mono is true, and omits it otherwise', () => {
    const { container } = render(
      <DetailList
        items={[
          { label: 'Courier ID', value: 'c-uuid-1234', mono: true },
          { label: 'Standard Text', value: 'Regular Value' },
        ]}
      />
    )

    const dds = container.querySelectorAll('dd')
    expect(dds[0]).toHaveClass('font-mono')
    expect(dds[0].textContent).toBe('c-uuid-1234')

    expect(dds[1]).not.toHaveClass('font-mono')
    expect(dds[1].textContent).toBe('Regular Value')
  })
})

// Row 235: the web pages keep a note's line breaks. JSDOM draws no CSS, so what can be pinned here is that the
// text reaches the <dd> with its line break intact and that every value carries `whitespace-pre-line`
// (keep line breaks, fold runs of spaces); the two lines on screen stay a browser check.
describe('DetailList keeps line breaks (row 235)', () => {
  // The two shapes the order form stores for admin (composeAdminNote), shared with orderForm.test.ts and the
  // courier app's jobCard tests: the floor line alone, and the floor line, a line break, then the note.
  const ADMIN_LINE = 'Floor: 3 · Doorbell: Papadopoulou'
  const ADMIN_LINE_AND_NOTE = `${ADMIN_LINE}\nRing twice`

  it('a value with a line break reaches its <dd> unchanged and is drawn with whitespace-pre-line', () => {
    const { container } = render(<DetailList items={[{ label: 'Notes', value: ADMIN_LINE_AND_NOTE }]} />)

    const dd = container.querySelector('dd')!
    expect(dd.textContent).toBe('Floor: 3 · Doorbell: Papadopoulou\nRing twice')
    expect(dd).toHaveClass('whitespace-pre-line')
    // pre-line, not pre or pre-wrap: runs of spaces still fold into one, as in any other text.
    expect(dd).not.toHaveClass('whitespace-pre')
    expect(dd).not.toHaveClass('whitespace-pre-wrap')
    // The label is not a value: it keeps the default wrapping.
    expect(container.querySelector('dt')).not.toHaveClass('whitespace-pre-line')
  })

  it('every value keeps line breaks (ruling: accepted for all values), mono, plain and empty ones too', () => {
    const { container } = render(
      <DetailList
        items={[
          { label: 'Notes', value: ADMIN_LINE_AND_NOTE },
          { label: 'Seller notes', value: 'Ring twice\nBlue door' },
          { label: 'Phone', value: '+30 24210 12345' },
          { label: 'Courier ID', value: 'c-uuid-1234', mono: true },
          { label: 'Empty', value: null },
        ]}
      />
    )

    const dds = container.querySelectorAll('dd')
    expect(dds).toHaveLength(5)
    dds.forEach((dd) => {
      expect(dd).toHaveClass('whitespace-pre-line')
      // The long-word wrap stays beside it.
      expect(dd).toHaveClass('break-words')
    })
    // A value with no line break reads exactly as before; mono and the empty dash are unchanged.
    expect(dds[2].textContent).toBe('+30 24210 12345')
    expect(dds[3]).toHaveClass('font-mono')
    expect(dds[4].textContent).toBe('—')
  })

  it('the floor line alone (no note) is one line, shown as it is', () => {
    const { container } = render(<DetailList items={[{ label: 'Notes', value: ADMIN_LINE }]} />)
    const dd = container.querySelector('dd')!
    expect(dd.textContent).toBe(ADMIN_LINE)
    expect(dd.textContent).not.toContain('\n')
    expect(dd).toHaveClass('whitespace-pre-line')
  })
})
