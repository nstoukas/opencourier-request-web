import type { PartnerComplaint } from '../../api/complaintsApi'

// Spec 0052 (row 83): every sentence the complaint section shows, keyed in one place. Row 47 (spec 0054)
// moved the words into the language files (src/i18n/resources, under `complaints.`); this object now
// holds their translation keys, so the section reads `t(COMPLAINT_TEXT.send)`.
export const COMPLAINT_TEXT = {
  sectionTitle: 'complaints.sectionTitle',
  intro: 'complaints.intro',
  open: 'complaints.open',
  whatHappened: 'complaints.whatHappened',
  textLabel: 'complaints.textLabel',
  textPlaceholder: 'complaints.textPlaceholder',
  send: 'complaints.send',
  cancel: 'common.cancel',
  sent: 'complaints.sent',
  sendFailed: 'complaints.sendFailed',
  listFailed: 'complaints.listFailed',
  filedOn: 'complaints.filedOn',
  statusOpen: 'complaints.statusOpen',
  openNote: 'complaints.openNote',
  statusDecided: 'complaints.statusDecided',
  statusWithdrawn: 'complaints.statusWithdrawn',
  // Spec 0078 (AC-7): in place of words that were erased.
  textErased: 'complaints.textErased',
  // Spec 0075 (row 267): a decision's finding, by the backend's code.
  finding: {
    NO_FAULT: 'complaints.findingNoFault',
    UPHELD: 'complaints.findingUpheld',
    UNCLEAR: 'complaints.findingUnclear',
  } as Record<string, string>,
  category: {
    LATE: 'complaints.categoryLate',
    RUDE: 'complaints.categoryRude',
    FOOD_DAMAGED: 'complaints.categoryFoodDamaged',
    OTHER: 'complaints.categoryOther',
  } as Record<string, string>,
} as const

// Spec 0075: the translation key of a decided complaint's heading: its finding's word, else "Outcome"
// (a decision made before findings, or a finding the page does not know, from a newer server).
export const complaintDecisionHeading = (finding: string | null): string =>
  (finding ? COMPLAINT_TEXT.finding[finding] : undefined) ?? COMPLAINT_TEXT.statusDecided

// Spec 0078 (AC-7): the three texts of a complaint, or `erasedWords` ("(text erased)") where they were once the co-op's
// period has passed. It stands only where there surely was a text: a decision had a note when it was upheld, or was made
// before there were findings; any other may have had none, so nothing is claimed there.
export function complaintWords(
  complaint: PartnerComplaint,
  erasedWords: string,
): Pick<PartnerComplaint, 'text' | 'outcome' | 'withdrawnReason'> {
  if (!complaint.textErasedAt) return complaint
  const noteWasRequired = !complaint.finding || complaint.finding === 'UPHELD'
  return { text: erasedWords, outcome: noteWasRequired ? erasedWords : null, withdrawnReason: erasedWords }
}

// The translation key of a category's label. A category the page does not know (a newer server) reads
// "Something else", never a raw code.
export const complaintCategoryLabel = (category: string): string =>
  COMPLAINT_TEXT.category[category] ?? COMPLAINT_TEXT.category.OTHER
