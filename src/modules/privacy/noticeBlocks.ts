// Copied into the courier app as opencourier-mobile's src/components/NoticeText/noticeBlocks.ts: change both together.
// Spec 0078 (the Decision's "a small renderer of their own"): the part of Markdown the privacy notices use, read into
// blocks the page draws with plain React elements. Headings (#, ##, ###), paragraphs, bullet lists (- or *), **bold**
// and [links](https://...). Anything else is shown as the text it is. No HTML is ever made from the text, so nothing in
// it can run in the browser.

export type Inline = { kind: 'text'; text: string } | { kind: 'bold'; text: string } | { kind: 'link'; text: string; href: string }

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
  | { kind: 'paragraph'; inlines: Inline[] }
  | { kind: 'list'; items: Inline[][] }

// **bold** or [text](address); everything between two of them is plain text.
const INLINE_PATTERN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
// Only links a reader can follow safely: web pages, an email, a phone number.
const SAFE_HREF = /^(https?:|mailto:|tel:)/i

function readInlines(text: string): Inline[] {
  const inlines: Inline[] = []
  let last = 0
  for (const match of Array.from(text.matchAll(INLINE_PATTERN))) {
    const at = match.index ?? 0
    if (at > last) inlines.push({ kind: 'text', text: text.slice(last, at) })
    const [whole, bold, linkText, href] = match
    if (bold !== undefined) inlines.push({ kind: 'bold', text: bold })
    else if (linkText !== undefined && href !== undefined && SAFE_HREF.test(href)) {
      inlines.push({ kind: 'link', text: linkText, href })
    } else inlines.push({ kind: 'text', text: whole })
    last = at + whole.length
  }
  if (last < text.length) inlines.push({ kind: 'text', text: text.slice(last) })
  return inlines
}

export function readNotice(markdown: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  let list: string[] | null = null
  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', inlines: readInlines(paragraph.join(' ')) })
    paragraph = []
  }
  const flushList = () => {
    if (list) blocks.push({ kind: 'list', items: list.map(readInlines) })
    list = null
  }
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim()
    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    const bullet = /^[-*]\s+(.*)$/.exec(line)
    if (line === '') {
      flushParagraph()
      flushList()
    } else if (heading) {
      flushParagraph()
      flushList()
      blocks.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, inlines: readInlines(heading[2]) })
    } else if (bullet) {
      flushParagraph()
      list = list ?? []
      list.push(bullet[1])
    } else if (list) {
      // A line under a bullet continues that bullet.
      list[list.length - 1] += ` ${line}`
    } else {
      paragraph.push(line)
    }
  }
  flushParagraph()
  flushList()
  return blocks
}
