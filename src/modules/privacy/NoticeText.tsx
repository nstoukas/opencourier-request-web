import { Fragment } from 'react'
import { readNotice, type Inline } from './noticeBlocks'

function Inlines({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((inline, index) =>
        inline.kind === 'bold' ? (
          <strong key={index}>{inline.text}</strong>
        ) : inline.kind === 'link' ? (
          <a key={index} href={inline.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {inline.text}
          </a>
        ) : (
          <Fragment key={index}>{inline.text}</Fragment>
        ),
      )}
    </>
  )
}

// Spec 0078: a privacy notice drawn from its Markdown (noticeBlocks.ts). The notice's own top heading is shown as an
// h2, since the page around it has its h1.
export function NoticeText({ markdown }: { markdown: string }) {
  return (
    <div className="space-y-4 break-words text-base leading-relaxed">
      {readNotice(markdown).map((block, index) => {
        if (block.kind === 'heading') {
          const className = block.level === 1 ? 'text-2xl font-semibold' : block.level === 2 ? 'pt-2 text-xl font-semibold' : 'text-lg font-semibold'
          const Heading = block.level === 3 ? 'h4' : block.level === 2 ? 'h3' : 'h2'
          return (
            <Heading key={index} className={className}>
              <Inlines inlines={block.inlines} />
            </Heading>
          )
        }
        if (block.kind === 'list') {
          return (
            <ul key={index} className="ml-5 list-disc space-y-2">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inlines inlines={item} />
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={index}>
            <Inlines inlines={block.inlines} />
          </p>
        )
      })}
    </div>
  )
}
