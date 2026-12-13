// Row 246: the sign in and reset wording, pinned in both languages.
// In Greek "Κωδικός" meant both the password and the six digit code from the email. Every sign in and reset
// sentence now says which one: "κωδικός πρόσβασης" (the password) or "κωδικός επαναφοράς" (the emailed code).
import { el } from './el'
import { en } from './en'
import { serverEl } from './serverEl'
import { serverEn } from './serverEn'

// Every form of the word (κωδικός, κωδικό, κωδικού, Κωδικός ...) and the word right after it.
function bareCodeWords(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(/(κωδικ[όοούς]+)(\s+(\S+))?/gi)) {
    const next = (match[3] ?? '').replace(/[.,;:!?]+$/, '')
    if (next !== 'πρόσβασης' && next !== 'επαναφοράς') found.push(match[0])
  }
  return found
}

function stringsOf(group: Record<string, unknown>): [string, string][] {
  return Object.entries(group).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
}

describe('Row 246: Greek sign in and reset words say which κωδικός they mean', () => {
  it('no sign in or reset sentence uses a bare κωδικός', () => {
    const bare = [...stringsOf(el.signIn), ...stringsOf(el.reset)]
      .map(([key, text]) => ({ key, bare: bareCodeWords(text) }))
      .filter((entry) => entry.bare.length > 0)
    expect(bare).toEqual([])
  })

  it('the sweep itself catches a bare κωδικός', () => {
    expect(bareCodeWords('Κωδικός')).toEqual(['Κωδικός'])
    expect(bareCodeWords('Κωδικός από το email')).toEqual(['Κωδικός από'])
    expect(bareCodeWords('Ορισμός νέου κωδικού')).toEqual(['κωδικού'])
    expect(bareCodeWords('Ο κωδικός επαναφοράς είναι λάθος')).toEqual([])
    expect(bareCodeWords('Ξεχάσατε τον κωδικό πρόσβασης;')).toEqual([])
  })

  it('the password is "κωδικός πρόσβασης" on the sign in card', () => {
    expect(el.signIn.password).toBe('Κωδικός πρόσβασης')
    expect(el.signIn.forgotPassword).toBe('Ξεχάσατε τον κωδικό πρόσβασης;')
    expect(el.signIn.wrongCredentials).toBe(
      'Το email και ο κωδικός πρόσβασης δεν ταιριάζουν. Ελέγξτε για λάθη και δοκιμάστε ξανά.',
    )
    // English already said "Password" and is unchanged.
    expect(en.signIn.password).toBe('Password')
  })

  it('the emailed code is "κωδικός επαναφοράς" and the new password "κωδικός πρόσβασης" on the reset card', () => {
    expect(el.reset.code).toBe('Κωδικός επαναφοράς από το email')
    expect(el.reset.sendCode).toBe('Στείλτε μου κωδικό επαναφοράς')
    expect(el.reset.newCode).toBe('Αποστολή νέου κωδικού επαναφοράς')
    expect(el.reset.setPassword).toBe('Ορισμός νέου κωδικού πρόσβασης')
    expect(el.reset.newPassword).toBe('Νέος κωδικός πρόσβασης')
    expect(en.reset.code).toBe('Code from the email')
    expect(en.reset.setPassword).toBe('Set new password')
  })

  it('a malformed email has its own sentence in both languages, not the wrong credentials one', () => {
    expect(en.signIn.badEmail).toBe("That doesn't look like an email address. Check it and try again.")
    expect(el.signIn.badEmail).toBe('Αυτό δεν μοιάζει με email. Ελέγξτε το και δοκιμάστε ξανά.')
    expect(en.signIn.badEmail).not.toBe(en.signIn.wrongCredentials)
    expect(el.signIn.badEmail).not.toBe(el.signIn.wrongCredentials)
  })

  it('the PO box key is gone and the street is "Street and number" / "Οδός και αριθμός"', () => {
    expect(en.address).not.toHaveProperty('streetOrPoBox')
    expect(el.address).not.toHaveProperty('streetOrPoBox')
    expect(en.address.streetAndNumber).toBe('Street and number')
    expect(el.address.streetAndNumber).toBe('Οδός και αριθμός')
  })
})

// The copies of the backend's own words this row changed (backend `260f7a7`, `a963805`). translationsParity.test.ts
// compares them with the backend's files word for word; these pin them even when that folder is absent.
describe('Row 246: copied server words', () => {
  it('a restaurant\'s reset mail names the sign in page, never the app, in both languages', () => {
    expect(serverEn.server.mail.resetBodyWebsite).toBe(
      "Type this code on the sign in page to set a new password. It works for 15 minutes. If you didn't ask for it, ignore this email.",
    )
    expect(serverEl.server.mail.resetBodyWebsite).toBe(
      'Πληκτρολογήστε αυτόν τον κωδικό επαναφοράς στη σελίδα σύνδεσης για να ορίσετε νέο κωδικό πρόσβασης. Ισχύει για 15 λεπτά. Αν δεν τον ζητήσατε εσείς, αγνοήστε αυτό το μήνυμα.',
    )
    expect(serverEn.server.mail.resetBodyWebsite).not.toMatch(/\bapp\b/)
    expect(serverEl.server.mail.resetBodyWebsite).not.toMatch(/εφαρμογή/)
  })

  it('the rider\'s reset mail is unchanged', () => {
    expect(serverEn.server.mail.resetBody).toBe(
      "Type this code in the app to set a new password. It works for 15 minutes. If you didn't ask for it, ignore this email.",
    )
  })

  it('Greek RESET_CODE_REFUSED says "κωδικός επαναφοράς", RESET_BY_EMAIL_OFF says "νέο κωδικό πρόσβασης"', () => {
    expect(serverEl.server.error.RESET_CODE_REFUSED).toBe('Ο κωδικός επαναφοράς είναι λάθος ή έχει λήξει. Ζητήστε νέο.')
    expect(serverEl.server.error.RESET_BY_EMAIL_OFF).toBe(
      'Η επαναφορά μέσω email δεν έχει ρυθμιστεί ακόμα. Ζητήστε από τον συνεταιρισμό να ορίσει νέο κωδικό πρόσβασης.',
    )
  })
})
