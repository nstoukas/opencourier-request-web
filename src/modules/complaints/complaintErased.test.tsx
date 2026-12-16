// Spec 0078 (AC-7): the words of a closed complaint are erased after the co-op's period. On the order page the restaurant
// then reads "(text erased)" / «(το κείμενο διαγράφηκε)» where its words, the co-op's note or the reason of a withdrawal
// surely were (decision 46.50), and still reads what it was about, the finding and the dates.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { fetchOrderComplaints, type PartnerComplaint } from '../../api/complaintsApi'
import { RiderComplaintSection } from './RiderComplaintSection'

jest.mock('../../api/complaintsApi', () => ({
  ...jest.requireActual('../../api/complaintsApi'),
  fetchOrderComplaints: jest.fn(),
  fileRiderComplaint: jest.fn(),
}))
const mockFetchOrderComplaints = fetchOrderComplaints as jest.MockedFunction<typeof fetchOrderComplaints>

type Language = 'en' | 'el'
const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' }

// What the backend leaves of an upheld complaint: an empty text and nulls.
const erased = (overrides: Partial<PartnerComplaint> = {}): PartnerComplaint => ({
  id: 'c-1',
  deliveryId: 'del-1',
  category: 'LATE',
  text: '',
  status: 'DECIDED',
  createdAt: '2024-12-10T10:00:00Z',
  finding: 'UPHELD',
  outcome: null,
  decidedAt: '2024-12-11T11:20:00Z',
  withdrawnReason: null,
  withdrawnAt: null,
  textErasedAt: '2026-12-16T02:40:00Z',
  ...overrides,
})

async function show(complaint: PartnerComplaint, language: Language = 'en') {
  mockFetchOrderComplaints.mockResolvedValue([complaint])
  // An order still running: the form to file a new complaint stays away, so anything to press belongs to this one.
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <RiderComplaintSection deliveryId="del-1" status="ACCEPTED" />
    </I18nextProvider>,
  )
  return screen.findByTestId('order-complaint')
}
const timesErased = (card: HTMLElement, language: Language = 'en') =>
  (card.textContent ?? '').split(ERASED[language]).length - 1

describe("a restaurant's complaint whose words were erased (spec 0078, AC-7)", () => {
  it.each([
    ['en' as const, 'Late', 'Upheld'],
    ['el' as const, 'Καθυστέρηση', 'Βάσιμη'],
  ])('%s: its words and the note read as erased; the kind, the finding and the dates stay', async (language, kind, finding) => {
    const card = await show(erased(), language)
    expect(timesErased(card, language)).toBe(2)
    expect(timesErased(card, language === 'en' ? 'el' : 'en')).toBe(0)
    expect(card).toHaveTextContent(kind)
    expect(card).toHaveTextContent(finding)
    // The two dates, whatever order the language writes them in.
    expect(card).toHaveTextContent(/10.*2024.*11.*2024/)
  })

  it('offers no photo, no reply and no edit', async () => {
    const card = await show(erased())
    expect(card.querySelector('button, a, input, textarea, img')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('a decision from before there were findings also had its text, so that reads as erased', async () => {
    expect(timesErased(await show(erased({ finding: null })))).toBe(2)
  })

  it.each(['NO_FAULT', 'UNCLEAR'] as const)('%s may have had no note, so only the complaint reads as erased', async (finding) => {
    expect(timesErased(await show(erased({ finding })))).toBe(1)
  })

  it.each(['en', 'el'] as const)('%s: the reason of a withdrawn one reads as erased, its date stays', async (language) => {
    const card = await show(
      erased({ status: 'WITHDRAWN', finding: null, decidedAt: null, withdrawnAt: '2024-12-13T08:00:00Z' }),
      language,
    )
    expect(timesErased(card, language)).toBe(2)
    expect(card).toHaveTextContent(/13.*2024/)
  })

  it('never shows words that are still there once the date is set', async () => {
    const card = await show(erased({ text: 'He shouted at Maria.', outcome: 'We spoke to him.' }))
    expect(card).not.toHaveTextContent(/Maria|spoke/)
  })

  it.each([
    ['null', null],
    ['missing, as from an older server', undefined],
  ])('while the words are held (textErasedAt %s) they show', async (_name, textErasedAt) => {
    const held = erased({ text: 'The rider was late.', outcome: 'He took a wrong turn.', textErasedAt })
    if (textErasedAt === undefined) delete held.textErasedAt
    const card = await show(held)
    expect(card).toHaveTextContent('The rider was late.')
    expect(card).toHaveTextContent('He took a wrong turn.')
    expect(timesErased(card)).toBe(0)
  })
})
