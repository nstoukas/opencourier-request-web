import React from 'react'
import '@testing-library/jest-dom'
import { render } from '@testing-library/react'
import { readNotice } from './noticeBlocks'
import { NoticeText } from './NoticeText'

// Spec 0078 (the Decision's "a small renderer of their own"): the notice's Markdown is drawn with plain React
// elements. Nothing in the text may become a link a reader should not follow, or markup.

describe('readNotice (blocks)', () => {
  it('reads headings by level, paragraphs and bullets', () => {
    const blocks = readNotice('# One\n\n## Two\n\n### Three\n\nA paragraph\nover two lines.\n\n- first\n* second')
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'heading', 'heading', 'paragraph', 'list'])
    expect(blocks.filter((b) => b.kind === 'heading').map((b: any) => b.level)).toEqual([1, 2, 3])
    const paragraph: any = blocks[3]
    expect(paragraph.inlines).toEqual([{ kind: 'text', text: 'A paragraph over two lines.' }])
    const list: any = blocks[4]
    expect(list.items).toHaveLength(2)
  })

  it('reads bold and a web link inside a line', () => {
    const [block]: any[] = readNotice('Keep **this** and see [our page](https://example.gr/x) now')
    expect(block.inlines).toEqual([
      { kind: 'text', text: 'Keep ' },
      { kind: 'bold', text: 'this' },
      { kind: 'text', text: ' and see ' },
      { kind: 'link', text: 'our page', href: 'https://example.gr/x' },
      { kind: 'text', text: ' now' },
    ])
  })

  it.each(['mailto:a@b.gr', 'tel:+302421000000', 'http://example.gr', 'HTTPS://example.gr'])('makes %s a link', (href) => {
    const [block]: any[] = readNotice(`[x](${href})`)
    expect(block.inlines).toEqual([{ kind: 'link', text: 'x', href }])
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>1</script>',
    'vbscript:x',
    'file:///etc/passwd',
    '//evil.example/x',
    '/relative/path',
  ])('does not make %s a link', (href) => {
    const [block]: any[] = readNotice(`[click](${href})`)
    expect(block.inlines.some((i: any) => i.kind === 'link')).toBe(false)
    // The reader still sees the text as it was written.
    expect(block.inlines.map((i: any) => i.text).join('')).toBe(`[click](${href})`)
  })

  it('continues a bullet on the line under it', () => {
    const [list]: any[] = readNotice('- first line\n  goes on\n- second')
    expect(list.items[0]).toEqual([{ kind: 'text', text: 'first line goes on' }])
  })

  it('reads an empty text as no blocks', () => {
    expect(readNotice('')).toEqual([])
  })
})

describe('NoticeText (what is drawn)', () => {
  it('draws the notice top heading as h2 and lower ones as h3 and h4', () => {
    const { container } = render(<NoticeText markdown={'# Top\n\n## Mid\n\n### Low'} />)
    expect(container.querySelector('h2')).toHaveTextContent('Top')
    expect(container.querySelector('h3')).toHaveTextContent('Mid')
    expect(container.querySelector('h4')).toHaveTextContent('Low')
    expect(container.querySelector('h1')).toBeNull()
  })

  it('draws paragraphs, bullets as list items, and bold as strong', () => {
    const { container } = render(<NoticeText markdown={'Hello **world**\n\n- one\n- two'} />)
    expect(container.querySelector('p')).toHaveTextContent('Hello world')
    expect(container.querySelector('p strong')).toHaveTextContent('world')
    expect(Array.from(container.querySelectorAll('ul li')).map((li) => li.textContent)).toEqual(['one', 'two'])
  })

  it('draws a safe link that opens in a new tab without leaking the opener', () => {
    const { container } = render(<NoticeText markdown="[dpa](https://www.dpa.gr)" />)
    const link = container.querySelector('a')!
    expect(link).toHaveAttribute('href', 'https://www.dpa.gr')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('draws a javascript: link as plain text, with no anchor', () => {
    const { container } = render(<NoticeText markdown="[click](javascript:alert(1))" />)
    expect(container.querySelector('a')).toBeNull()
    expect(container.textContent).toContain('[click](javascript:alert(1))')
  })

  it('shows raw HTML as text and never makes markup of it', () => {
    const { container } = render(
      <NoticeText markdown={'<script>window.__hacked = 1</script>\n\n<img src=x onerror="window.__hacked = 1">\n\n- <b>bold?</b>'} />,
    )
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('<script>window.__hacked = 1</script>')
    expect(container.textContent).toContain('<b>bold?</b>')
    expect((window as any).__hacked).toBeUndefined()
  })
})
