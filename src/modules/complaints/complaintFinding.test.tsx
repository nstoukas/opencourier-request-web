// Row 267 (spec 0075, AC-7): on the order page, the restaurant's own decided complaint shows the
// co-op's coded finding in the restaurant's language, in place of the "Outcome" heading, with the note
// under it when there is one. A decision made before findings keeps "Outcome" over its text, and a
// finding this page does not know (a newer server) never shows its raw code.
// Review ruling: all three findings are pinned in both languages, so a misspelled key cannot fall back
// to "Outcome" unnoticed. Value 5: the finding is shown on the restaurant's own complaint only, never
// as a count or a tally about the rider.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { RiderComplaintSection } from './RiderComplaintSection'
import { fetchOrderComplaints, type PartnerComplaint } from '../../api/complaintsApi'
import { createI18n } from '../../i18n/createI18n'
import { COMPLAINT_TEXT, complaintDecisionHeading } from './complaintText'

jest.mock('../../api/complaintsApi', () => ({
  ...jest.requireActual('../../api/complaintsApi'),
  fetchOrderComplaints: jest.fn(),
  fileRiderComplaint: jest.fn(),
}))

const mockFetchOrderComplaints = fetchOrderComplaints as jest.MockedFunction<typeof fetchOrderComplaints>

// The words the spec gives each finding (AC-5, AC-7), and the old heading.
const WORDS = {
  en: { NO_FAULT: 'No fault', UPHELD: 'Upheld', UNCLEAR: 'Unclear', outcome: 'Outcome' },
  el: { NO_FAULT: 'Χωρίς υπαιτιότητα', UPHELD: 'Βάσιμη', UNCLEAR: 'Αδιευκρίνιστη', outcome: 'Απόφαση' },
} as const

const FINDINGS = ['NO_FAULT', 'UPHELD', 'UNCLEAR'] as const

function decided(overrides: Partial<PartnerComplaint> = {}): PartnerComplaint {
  return {
    id: 'c-267',
    deliveryId: 'del-267',
    category: 'LATE',
    text: 'The rider was 40 minutes late',
    status: 'DECIDED',
    createdAt: '2026-12-10T10:00:00Z',
    finding: 'UPHELD',
    outcome: 'The rider took a wrong turn; spoken to.',
    decidedAt: '2026-12-11T10:00:00Z',
    withdrawnReason: null,
    withdrawnAt: null,
    ...overrides,
  }
}

// The decision block of one complaint card: the bordered box holding the heading and the note.
function decisionBlock(card: HTMLElement): HTMLElement {
  const block = card.querySelector('div.border-l-2')
  if (!block) throw new Error('no decision block in the complaint card')
  return block as HTMLElement
}

// The heading line of the decision block, without the " · date" part.
function headingWord(card: HTMLElement): string {
  const heading = decisionBlock(card).querySelector('p')
  if (!heading) throw new Error('no heading in the decision block')
  return (heading.firstChild?.textContent ?? '').trim()
}

async function renderIn(lang: 'en' | 'el', complaints: PartnerComplaint[]) {
  mockFetchOrderComplaints.mockResolvedValue(complaints)
  const i18n = createI18n(lang)
  render(
    <I18nextProvider i18n={i18n}>
      <RiderComplaintSection deliveryId="del-267" status="DROPPED_OFF" />
    </I18nextProvider>,
  )
  await waitFor(() => expect(screen.getAllByTestId('order-complaint').length).toBe(complaints.length))
  return screen.getAllByTestId('order-complaint')
}

describe('complaintDecisionHeading (row 267, spec 0075, AC-7)', () => {
  const en = createI18n('en')
  const el = createI18n('el')

  it.each(FINDINGS)('words %s in English', (finding) => {
    expect(en.t(complaintDecisionHeading(finding))).toBe(WORDS.en[finding])
  })

  it.each(FINDINGS)('words %s in Greek', (finding) => {
    expect(el.t(complaintDecisionHeading(finding))).toBe(WORDS.el[finding])
  })

  it('gives each finding its own key, never the "Outcome" key', () => {
    const keys = FINDINGS.map((finding) => complaintDecisionHeading(finding))
    expect(new Set(keys).size).toBe(3)
    expect(keys).not.toContain(COMPLAINT_TEXT.statusDecided)
  })

  it('gives "Outcome" for a decision made before findings (null), in both languages', () => {
    expect(complaintDecisionHeading(null)).toBe(COMPLAINT_TEXT.statusDecided)
    expect(en.t(complaintDecisionHeading(null))).toBe('Outcome')
    expect(el.t(complaintDecisionHeading(null))).toBe('Απόφαση')
  })

  it('gives "Outcome" for a finding this page does not know, never the raw code', () => {
    expect(complaintDecisionHeading('PARTLY_UPHELD')).toBe(COMPLAINT_TEXT.statusDecided)
    expect(en.t(complaintDecisionHeading('PARTLY_UPHELD'))).toBe('Outcome')
    expect(el.t(complaintDecisionHeading('PARTLY_UPHELD'))).toBe('Απόφαση')
  })
})

describe('RiderComplaintSection shows the finding on a decided complaint (row 267, spec 0075, AC-7)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe.each(['en', 'el'] as const)('in %s', (lang) => {
    it.each(FINDINGS)('shows %s as the heading in place of "Outcome", with the note under it', async (finding) => {
      const note = 'The co-op looked into it.'
      const [card] = await renderIn(lang, [decided({ finding, outcome: note })])

      expect(headingWord(card)).toBe(WORDS[lang][finding])
      expect(within(card).queryByText(new RegExp(`^${WORDS[lang].outcome}$`))).not.toBeInTheDocument()
      expect(decisionBlock(card).textContent).not.toContain(WORDS[lang].outcome)
      // The note is its own line under the heading.
      const lines = decisionBlock(card).querySelectorAll('p')
      expect(lines).toHaveLength(2)
      expect(lines[1]).toHaveTextContent(note)
      // The raw code never reaches the page.
      expect(card.textContent).not.toContain(finding)
    })

    it('shows a finding with no note as the word alone, with no empty note line', async () => {
      const [card] = await renderIn(lang, [decided({ finding: 'NO_FAULT', outcome: null })])

      expect(headingWord(card)).toBe(WORDS[lang].NO_FAULT)
      expect(decisionBlock(card).querySelectorAll('p')).toHaveLength(1)
    })

    it('shows a decision made before findings under the old heading, with its text', async () => {
      const [card] = await renderIn(lang, [
        decided({ finding: null, outcome: 'Co-op spoke with the rider about the delay.' }),
      ])

      expect(headingWord(card)).toBe(WORDS[lang].outcome)
      expect(within(card).getByText('Co-op spoke with the rider about the delay.')).toBeInTheDocument()
      for (const finding of FINDINGS) {
        expect(card.textContent).not.toContain(WORDS[lang][finding])
      }
    })

    it('shows a finding this page does not know under the old heading, never the raw code', async () => {
      const [card] = await renderIn(lang, [
        decided({ finding: 'PARTLY_UPHELD' as PartnerComplaint['finding'], outcome: 'Some note' }),
      ])

      expect(headingWord(card)).toBe(WORDS[lang].outcome)
      expect(card.textContent).not.toContain('PARTLY_UPHELD')
      expect(within(card).getByText('Some note')).toBeInTheDocument()
    })
  })

  it('shows no finding on an open or withdrawn complaint', async () => {
    const cards = await renderIn('en', [
      decided({ id: 'c-open', status: 'OPEN', finding: null, outcome: null, decidedAt: null }),
      decided({
        id: 'c-withdrawn',
        status: 'WITHDRAWN',
        finding: null,
        outcome: null,
        decidedAt: null,
        withdrawnReason: 'Filed on the wrong order',
        withdrawnAt: '2026-12-11T10:00:00Z',
      }),
    ])

    for (const card of cards) {
      for (const finding of FINDINGS) {
        expect(card.textContent).not.toContain(WORDS.en[finding])
      }
      expect(card.textContent).not.toContain('Outcome')
    }
  })

  // Value 5: each finding belongs to its own complaint. The section never sums them up about the rider.
  it('shows each finding inside its own complaint card only, with no tally of findings (value 5)', async () => {
    const complaints = [
      decided({ id: 'c-a', finding: 'UPHELD', outcome: 'First note' }),
      decided({ id: 'c-b', finding: 'UPHELD', outcome: 'Second note' }),
      decided({ id: 'c-c', finding: 'NO_FAULT', outcome: null }),
    ]
    const cards = await renderIn('en', complaints)

    expect(cards.map(headingWord)).toEqual(['Upheld', 'Upheld', 'No fault'])
    // Outside the cards, the section holds only its own title and filing controls: no line about findings.
    const section = screen.getByTestId('rider-complaint')
    const outside = section.cloneNode(true) as HTMLElement
    outside.querySelectorAll('[data-testid="order-complaint"]').forEach((card) => card.remove())
    for (const word of ['Upheld', 'No fault', 'Unclear', 'upheld', 'finding']) {
      expect(outside.textContent).not.toContain(word)
    }
    expect(outside.textContent).not.toMatch(/\d/)
  })
})
