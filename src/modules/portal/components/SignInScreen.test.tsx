import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { SignInScreen, signInErrorMessage } from './SignInScreen'
import * as api from '../../../api/manualRequestApi'
import { createI18n } from '../../../i18n/createI18n'
import {
  forgetChosenBeforeSignIn,
  markChosenBeforeSignIn,
  wasChosenBeforeSignIn,
} from '../../../i18n/languageChoice'

// Mock next/head so head title tags render safely in jsdom
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

// Mock toast notifications
const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return {
    ...actual,
    toast: (...args: any[]) => mockToast(...args),
  }
})

// Mock API login and language calls
jest.mock('../../../api/manualRequestApi', () => {
  const actual = jest.requireActual('../../../api/manualRequestApi')
  return {
    ...actual,
    loginPartner: jest.fn(),
    saveAccountLanguage: jest.fn().mockResolvedValue(undefined),
  }
})

describe('signInErrorMessage() helper', () => {
  const t = createI18n('en').t

  it('maps 400, 401, 403, and 404 to wrong credentials wording with no HTTP code digits', () => {
    const statuses = [400, 401, 403, 404]
    for (const status of statuses) {
      const error = new Error('Raw backend error message') as api.SignInError
      error.status = status
      const key = signInErrorMessage(error)
      expect(key).toBe('signIn.wrongCredentials')
      const message = t(key)
      expect(message).toBe("That email and password don't match. Check for typos and try again.")
      // Pin: plain words and never an HTTP code or digits of an HTTP status
      expect(message).not.toMatch(/\b(400|401|403|404)\b/)
      expect(message).not.toContain('Raw backend error')
    }
  })

  it('maps 429 to rate limit wording with no HTTP code digits', () => {
    const error = new Error('Too Many Requests') as api.SignInError
    error.status = 429
    const key = signInErrorMessage(error)
    expect(key).toBe('signIn.tooManyTries')
    const message = t(key)
    expect(message).toBe('Too many tries in a row. Wait a minute, then try again.')
    expect(message).not.toMatch(/\b429\b/)
  })

  it('maps 5xx server errors and network failures to server/network wording with no HTTP code digits', () => {
    const serverStatuses = [500, 502, 503, 504]
    for (const status of serverStatuses) {
      const error = new Error('Internal Server Error') as api.SignInError
      error.status = status
      const key = signInErrorMessage(error)
      expect(key).toBe('signIn.serverDown')
      const message = t(key)
      expect(message).toBe("The co-op's server didn't answer. Check your internet connection and try again in a minute.")
      expect(message).not.toMatch(/\b(500|502|503|504)\b/)
    }

    // Network failure with no status code
    const networkError = new Error('Failed to fetch')
    expect(signInErrorMessage(networkError)).toBe('signIn.serverDown')
    expect(t(signInErrorMessage(networkError))).toBe(
      "The co-op's server didn't answer. Check your internet connection and try again in a minute."
    )

    // Non-object thrown value
    expect(signInErrorMessage('unknown error')).toBe('signIn.serverDown')
    expect(signInErrorMessage(null)).toBe('signIn.serverDown')
  })
})

describe('signInErrorMessage() helper, row 246 rulings', () => {
  const tEn = createI18n('en').t
  const tEl = createI18n('el').t

  it('maps a 400 marked BAD_EMAIL to the bad email line, in English and Greek', () => {
    const error = Object.assign(new Error('Enter a valid email and password.'), { status: 400, code: 'BAD_EMAIL' })
    const key = signInErrorMessage(error)
    expect(key).toBe('signIn.badEmail')
    expect(tEn(key)).toBe("That doesn't look like an email address. Check it and try again.")
    expect(tEl(key)).toBe('Αυτό δεν μοιάζει με email. Ελέγξτε το και δοκιμάστε ξανά.')
  })

  it('keeps "don\'t match" for a 400 with no code or another code (a too short password is never a restaurant\'s)', () => {
    expect(signInErrorMessage(Object.assign(new Error('x'), { status: 400 }))).toBe('signIn.wrongCredentials')
    expect(signInErrorMessage(Object.assign(new Error('x'), { status: 400, code: 'BAD_REQUEST' }))).toBe(
      'signIn.wrongCredentials',
    )
  })
})

describe('SignInScreen component', () => {
  const onSignedInMock = jest.fn()

  const originalCookie = document.cookie
  const originalLang = document.documentElement.lang

  beforeEach(() => {
    jest.clearAllMocks()
    forgetChosenBeforeSignIn()
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    document.cookie = originalCookie
    document.documentElement.lang = originalLang
    forgetChosenBeforeSignIn()
  })

  it('renders sign in card matching redesign notes: logo, title, email, password, and full width button', () => {
    render(<SignInScreen onSignedIn={onSignedInMock} />)

    // Logo with alt="OpenCourier"
    const logo = screen.getByRole('img', { name: 'OpenCourier' })
    expect(logo).toBeInTheDocument()
    expect(logo).toHaveAttribute('src', '/opencourier-sign.png')

    // Title and description
    expect(screen.getByRole('heading', { name: 'Restaurant Portal', level: 1 })).toBeInTheDocument()
    expect(
      screen.getByText('Sign in with the email and password the co-op gave your restaurant.')
    ).toBeInTheDocument()

    // Email field
    const emailInput = screen.getByLabelText(/^Email/i)
    expect(emailInput).toBeInTheDocument()
    expect(emailInput).toHaveAttribute('type', 'email')
    expect(emailInput).toHaveAttribute('autoComplete', 'username')
    expect(emailInput).toHaveClass('h-12', 'text-base', 'md:text-base', 'border-input') // 48px touch target, 16px at md+
    expect(emailInput).not.toHaveClass('h-9')
    expect(emailInput).not.toHaveClass('md:text-sm')
    expect(emailInput).not.toHaveClass('border-border-strong')

    // Password field with forgot password button (Row 153)
    const passwordInput = screen.getByLabelText(/^Password/i)
    expect(passwordInput).toBeInTheDocument()
    expect(passwordInput).toHaveAttribute('type', 'password')
    expect(passwordInput).toHaveAttribute('autoComplete', 'current-password')
    expect(passwordInput).toHaveClass('h-12', 'text-base', 'md:text-base', 'border-input') // 48px touch target, 16px at md+
    expect(passwordInput).not.toHaveClass('h-9')
    expect(passwordInput).not.toHaveClass('md:text-sm')
    expect(passwordInput).not.toHaveClass('border-border-strong')
    expect(screen.getByRole('button', { name: 'Forgot your password?' })).toBeInTheDocument()

    // Full width Sign In submit button
    const submitBtn = screen.getByRole('button', { name: /^Sign In$/i })
    expect(submitBtn).toBeInTheDocument()
    expect(submitBtn).toHaveAttribute('type', 'submit')
    expect(submitBtn).toHaveClass('w-full')

    // PINNED: The destructive Alert is absent before any attempt
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Could not sign in/i)).not.toBeInTheDocument()

    // Confirm deleted Sign Up button and Display Name field do not exist anywhere in DOM
    expect(screen.queryByRole('button', { name: /Sign Up/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Display Name/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Sign Up/i)).not.toBeInTheDocument()
  })

  it('shows destructive Alert when submitted with empty email or password, without calling API', async () => {
    render(<SignInScreen onSignedIn={onSignedInMock} />)

    // Submit empty form
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    // PINNED: Alert shown after failed attempt
    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(alert).toHaveClass('text-destructive')
    expect(screen.getByText('Could not sign in')).toBeInTheDocument()
    expect(screen.getByText('Enter your email and password, then press Sign In.')).toBeInTheDocument()

    // API was never called
    expect(api.loginPartner).not.toHaveBeenCalled()
    expect(onSignedInMock).not.toHaveBeenCalled()
  })

  it('shows empty fields message and does not call API when only email is filled', async () => {
    render(<SignInScreen onSignedIn={onSignedInMock} />)

    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(alert).toHaveClass('text-destructive')
    expect(screen.getByText('Could not sign in')).toBeInTheDocument()
    expect(screen.getByText('Enter your email and password, then press Sign In.')).toBeInTheDocument()

    expect(api.loginPartner).not.toHaveBeenCalled()
    expect(onSignedInMock).not.toHaveBeenCalled()
  })

  it('shows empty fields message and does not call API when only password is filled', async () => {
    render(<SignInScreen onSignedIn={onSignedInMock} />)

    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(alert).toHaveClass('text-destructive')
    expect(screen.getByText('Could not sign in')).toBeInTheDocument()
    expect(screen.getByText('Enter your email and password, then press Sign In.')).toBeInTheDocument()

    expect(api.loginPartner).not.toHaveBeenCalled()
    expect(onSignedInMock).not.toHaveBeenCalled()
  })

  it('Enter key submits the form (real form submission)', async () => {
    ;(api.loginPartner as jest.Mock).mockResolvedValue({ email: 'restaurant@volos.test' })

    render(<SignInScreen onSignedIn={onSignedInMock} />)

    const emailInput = screen.getByLabelText(/^Email/i)
    const passwordInput = screen.getByLabelText(/^Password/i)

    fireEvent.change(emailInput, { target: { value: 'restaurant@volos.test' } })
    fireEvent.change(passwordInput, { target: { value: 'mypassword123' } })

    // Submit via form submit event (simulating Enter keypress in input)
    const form = emailInput.closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form!)

    await waitFor(() => {
      expect(api.loginPartner).toHaveBeenCalledWith('restaurant@volos.test', 'mypassword123')
    })
    expect(onSignedInMock).toHaveBeenCalledTimes(1)
  })

  it('handles successful sign in: trims email, clears password, calls onSignedIn, and stores no client credentials', async () => {
    ;(api.loginPartner as jest.Mock).mockResolvedValue({ email: 'restaurant@volos.test' })

    render(<SignInScreen onSignedIn={onSignedInMock} />)

    const emailInput = screen.getByLabelText(/^Email/i)
    const passwordInput = screen.getByLabelText(/^Password/i)

    fireEvent.change(emailInput, { target: { value: '  restaurant@volos.test  ' } })
    fireEvent.change(passwordInput, { target: { value: 'secretpass' } })

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    await waitFor(() => {
      expect(api.loginPartner).toHaveBeenCalledWith('restaurant@volos.test', 'secretpass')
    })

    await waitFor(() => {
      expect(onSignedInMock).toHaveBeenCalledTimes(1)
    })

    // Password field is cleared on success
    expect(passwordInput).toHaveValue('')

    // Alert remains absent
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // PINNED: Browser never holds a credential in client storage
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('displays plain words Alert with no HTTP digits on 401/403 failure', async () => {
    const error = new Error('These credentials are incorrect') as api.SignInError
    error.status = 401
    ;(api.loginPartner as jest.Mock).mockRejectedValue(error)

    render(<SignInScreen onSignedIn={onSignedInMock} />)

    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'wrong@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'wrongpass' } })

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(screen.getByText('Could not sign in')).toBeInTheDocument()
    // Plain words message
    expect(
      screen.getByText("That email and password don't match. Check for typos and try again.")
    ).toBeInTheDocument()

    // PINNED: Never an HTTP code or digits of an HTTP status code
    expect(alert.textContent).not.toMatch(/\b(400|401|403|404|429|500)\b/)
    // Never backend's raw text
    expect(alert.textContent).not.toContain('These credentials are incorrect')

    expect(onSignedInMock).not.toHaveBeenCalled()
  })

  it('displays rate limit Alert on 429 status', async () => {
    const error = new Error('Rate limit') as api.SignInError
    error.status = 429
    ;(api.loginPartner as jest.Mock).mockRejectedValue(error)

    render(<SignInScreen onSignedIn={onSignedInMock} />)

    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'chef@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secret' } })

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(
      screen.getByText('Too many tries in a row. Wait a minute, then try again.')
    ).toBeInTheDocument()
    expect(alert.textContent).not.toMatch(/\b429\b/)
  })

  it('displays server failure Alert on 500 status or network drop', async () => {
    const error = new Error('Network failure') as api.SignInError
    error.status = 500
    ;(api.loginPartner as jest.Mock).mockRejectedValue(error)

    render(<SignInScreen onSignedIn={onSignedInMock} />)

    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'chef@example.com' } })
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secret' } })

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(
      screen.getByText("The co-op's server didn't answer. Check your internet connection and try again in a minute.")
    ).toBeInTheDocument()
    expect(alert.textContent).not.toMatch(/\b500\b/)
  })

  it('renders notice in Alert with role="status" when notice prop is provided (spec 0017, AC-5)', () => {
    render(<SignInScreen onSignedIn={onSignedInMock} notice="Your session ended. Sign in again." />)

    const noticeAlert = screen.getByRole('status')
    expect(noticeAlert).toBeInTheDocument()
    expect(noticeAlert).toHaveTextContent('Your session ended. Sign in again.')
  })

  describe('language handling on sign in (spec 0054, cross check 2, decision 47.55)', () => {
    it('applies account language at sign in when card switch was not used beforehand', async () => {
      // Backend says user account language is English ('en')
      ;(api.loginPartner as jest.Mock).mockResolvedValue({
        email: 'restaurant@volos.test',
        language: 'en',
      })

      const i18n = createI18n('el')
      document.documentElement.lang = 'el'

      render(
        <I18nextProvider i18n={i18n}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )

      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
      fireEvent.change(screen.getByLabelText(/Password|Κωδικός/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /Σύνδεση|Sign In/i }))

      await waitFor(() => {
        expect(onSignedInMock).toHaveBeenCalledTimes(1)
      })

      // The account's language wins: switched to 'en'
      expect(i18n.language).toBe('en')
      expect(document.cookie).toContain('oc_lang=en')
      expect(document.documentElement.lang).toBe('en')

      // Since user did not override on the card, saveAccountLanguage is NOT called
      expect(api.saveAccountLanguage).not.toHaveBeenCalled()
      expect(wasChosenBeforeSignIn()).toBe(false)
    })

    it('saves user choice to account when switch on the sign in card was used first', async () => {
      // Backend says user account language is Greek ('el')
      ;(api.loginPartner as jest.Mock).mockResolvedValue({
        email: 'restaurant@volos.test',
        language: 'el',
      })

      const i18n = createI18n('el')
      render(
        <I18nextProvider i18n={i18n}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )

      // User interacts with language switch on card, picking English ('en')
      const enBtn = screen.getByRole('button', { name: 'English' })
      fireEvent.click(enBtn)
      expect(wasChosenBeforeSignIn()).toBe(true)

      // Now signs in
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

      await waitFor(() => {
        expect(onSignedInMock).toHaveBeenCalledTimes(1)
      })

      // Card choice ('en') wins and is saved to the account
      expect(api.saveAccountLanguage).toHaveBeenCalledWith('en')
      expect(i18n.language).toBe('en')
      expect(document.documentElement.lang).toBe('en')
      // Choice is forgotten after sign in completes
      expect(wasChosenBeforeSignIn()).toBe(false)
    })

    it('shows destructive toast when saving card choice to account fails, still completing sign in', async () => {
      ;(api.loginPartner as jest.Mock).mockResolvedValue({
        email: 'restaurant@volos.test',
        language: 'el',
      })
      ;(api.saveAccountLanguage as jest.Mock).mockRejectedValueOnce(new Error('Save failed'))

      const i18n = createI18n('el')
      render(
        <I18nextProvider i18n={i18n}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )

      // User chooses English on card
      const enBtn = screen.getByRole('button', { name: 'English' })
      fireEvent.click(enBtn)

      // User signs in
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

      await waitFor(() => {
        expect(onSignedInMock).toHaveBeenCalledTimes(1)
      })

      // Shows failure toast
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith({
          title: i18n.t('language.saveFailed'),
          variant: 'destructive',
        })
      })

      // Page stays in chosen language and choice is forgotten
      expect(i18n.language).toBe('en')
      expect(wasChosenBeforeSignIn()).toBe(false)
    })

    it('keeps current language when account language is null and card switch was not used', async () => {
      ;(api.loginPartner as jest.Mock).mockResolvedValue({
        email: 'restaurant@volos.test',
        language: null,
      })

      const i18n = createI18n('el')
      render(
        <I18nextProvider i18n={i18n}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )

      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
      fireEvent.change(screen.getByLabelText(/Password|Κωδικός/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /Σύνδεση|Sign In/i }))

      await waitFor(() => {
        expect(onSignedInMock).toHaveBeenCalledTimes(1)
      })

      expect(i18n.language).toBe('el')
      expect(api.saveAccountLanguage).not.toHaveBeenCalled()
    })
  })

  describe('forgot password navigation (Row 153)', () => {
    it('clicking "Forgot your password?" shows PasswordReset with initial email and back button returns with typed email', () => {
      render(<SignInScreen onSignedIn={onSignedInMock} />)

      // Type email and password
      const emailInput = screen.getByLabelText(/^Email/i)
      const passwordInput = screen.getByLabelText(/^Password/i)
      fireEvent.change(emailInput, { target: { value: 'chef@restaurant.gr' } })
      fireEvent.change(passwordInput, { target: { value: 'oldsecret' } })

      // Click "Forgot your password?"
      const forgotBtn = screen.getByRole('button', { name: 'Forgot your password?' })
      fireEvent.click(forgotBtn)

      // Sign-in form is replaced by PasswordReset component
      expect(screen.queryByRole('button', { name: /^Sign In$/i })).not.toBeInTheDocument()
      expect(screen.getByText('Enter your sign in email. If it has a restaurant login, we email you a code.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Email me a code' })).toBeInTheDocument()

      // The email input in PasswordReset has the initial email
      const resetEmailInput = screen.getByLabelText(/^Email/i)
      expect(resetEmailInput).toHaveValue('chef@restaurant.gr')

      // User changes the email in reset view
      fireEvent.change(resetEmailInput, { target: { value: 'newchef@restaurant.gr' } })

      // Click "Back to sign in"
      const backBtn = screen.getByRole('button', { name: 'Back to sign in' })
      fireEvent.click(backBtn)

      // Returns to sign in form with updated email and cleared password
      expect(screen.getByRole('button', { name: /^Sign In$/i })).toBeInTheDocument()
      const restoredEmailInput = screen.getByLabelText(/^Email/i)
      const restoredPasswordInput = screen.getByLabelText(/^Password/i)
      expect(restoredEmailInput).toHaveValue('newchef@restaurant.gr')
      expect(restoredPasswordInput).toHaveValue('')
    })

    it('renders "Ξεχάσατε τον κωδικό πρόσβασης;" in Greek (row 246: the password is never a bare κωδικός)', () => {
      const i18n = createI18n('el')
      render(
        <I18nextProvider i18n={i18n}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )

      expect(screen.getByRole('button', { name: 'Ξεχάσατε τον κωδικό πρόσβασης;' })).toBeInTheDocument()
    })
  })

  // Row 246: a malformed email said "That email and password don't match", which sends the restaurant to the
  // password. The page now says the email looks wrong, before sending, in both languages.
  describe('Row 246: a malformed email is said as one, before sending', () => {
    const badEmailEn = "That doesn't look like an email address. Check it and try again."
    const badEmailEl = 'Αυτό δεν μοιάζει με email. Ελέγξτε το και δοκιμάστε ξανά.'

    function renderIn(language: 'en' | 'el') {
      return render(
        <I18nextProvider i18n={createI18n(language)}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )
    }

    it('"ana@shop" shows the bad email line in English, never "don\'t match", and sends nothing', async () => {
      renderIn('en')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(badEmailEn)
      expect(alert.textContent).not.toMatch(/don't match/)
      expect(api.loginPartner).not.toHaveBeenCalled()
      expect(onSignedInMock).not.toHaveBeenCalled()
    })

    it('"nikos@" shows the bad email line in Greek and sends nothing', async () => {
      renderIn('el')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'nikos@' } })
      fireEvent.change(screen.getByLabelText('Κωδικός πρόσβασης'), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: 'Σύνδεση' }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(badEmailEl)
      expect(alert.textContent).not.toMatch(/δεν ταιριάζουν/)
      expect(api.loginPartner).not.toHaveBeenCalled()
    })

    // A type="email" input already strips surrounding spaces from its value (browsers and JSDOM alike), so
    // this pins what the restaurant sees, not the .trim() call itself.
    it('surrounding spaces: "  ana@shop  " is refused, "  ana@shop.gr  " is sent as ana@shop.gr', async () => {
      ;(api.loginPartner as jest.Mock).mockResolvedValue({ email: 'ana@shop.gr', language: null })
      renderIn('en')
      const emailInput = screen.getByLabelText(/^Email/i)
      fireEvent.change(emailInput, { target: { value: '  ana@shop  ' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
      expect(await screen.findByRole('alert')).toHaveTextContent(badEmailEn)
      expect(api.loginPartner).not.toHaveBeenCalled()

      fireEvent.change(emailInput, { target: { value: '  ana@shop.gr  ' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
      await waitFor(() => expect(api.loginPartner).toHaveBeenCalledWith('ana@shop.gr', 'secretpass'))
      await waitFor(() => expect(onSignedInMock).toHaveBeenCalledTimes(1))
    })

    it('empty fields come first: a malformed email with no password still says the fields are missing', async () => {
      renderIn('en')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email and password, then press Sign In.')
      expect(screen.queryByText(badEmailEn)).not.toBeInTheDocument()
      expect(api.loginPartner).not.toHaveBeenCalled()
    })

    // Review Minor, ruled: an email the page lets through but the sign in route refuses (zod's .email() is
    // stricter than the page's pattern) comes back as a 400 marked BAD_EMAIL, and reads as the bad email line.
    it('a 400 marked BAD_EMAIL from the route ("ana@shop..gr") shows the bad email line in English and Greek', async () => {
      const refusal = Object.assign(new Error('Enter a valid email and password.'), { status: 400, code: 'BAD_EMAIL' })
      ;(api.loginPartner as jest.Mock).mockRejectedValue(refusal)

      const en = renderIn('en')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop..gr' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
      const alertEn = await screen.findByRole('alert')
      expect(alertEn).toHaveTextContent(badEmailEn)
      expect(alertEn.textContent).not.toMatch(/don't match/)
      expect(api.loginPartner).toHaveBeenCalledWith('ana@shop..gr', 'secretpass')
      en.unmount()

      renderIn('el')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop..gr' } })
      fireEvent.change(screen.getByLabelText('Κωδικός πρόσβασης'), { target: { value: 'secretpass' } })
      fireEvent.click(screen.getByRole('button', { name: 'Σύνδεση' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(badEmailEl)
    })

    it('a 400 with no code (a password the backend refuses as too short) still reads "don\'t match"', async () => {
      const refusal = Object.assign(new Error('password must be longer than or equal to 8 characters'), { status: 400 })
      ;(api.loginPartner as jest.Mock).mockRejectedValue(refusal)
      renderIn('en')
      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop.gr' } })
      fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'short' } })
      fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        "That email and password don't match. Check for typos and try again.",
      )
      expect(screen.queryByText(badEmailEn)).not.toBeInTheDocument()
    })
  })

  // Row 246: in Greek "Κωδικός" meant both the password and the emailed code. The sign in card always says
  // "κωδικός πρόσβασης" for the password; English already said "password" and is unchanged.
  describe('Row 246: the Greek sign in card says "κωδικός πρόσβασης" for the password', () => {
    it('labels the password field "Κωδικός πρόσβασης" in Greek and "Password" in English', () => {
      const el = render(
        <I18nextProvider i18n={createI18n('el')}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )
      expect(screen.getByLabelText('Κωδικός πρόσβασης')).toHaveAttribute('type', 'password')
      expect(
        screen.getByText('Συνδεθείτε με το email και τον κωδικό πρόσβασης που έδωσε ο συνεταιρισμός στο κατάστημά σας.'),
      ).toBeInTheDocument()
      el.unmount()

      render(
        <I18nextProvider i18n={createI18n('en')}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )
      expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    })

    it('says the missing fields and the wrong credentials with "κωδικό πρόσβασης" / "κωδικός πρόσβασης" in Greek', async () => {
      const error = Object.assign(new Error('Invalid credentials'), { status: 401 })
      ;(api.loginPartner as jest.Mock).mockRejectedValue(error)
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <SignInScreen onSignedIn={onSignedInMock} />
        </I18nextProvider>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Σύνδεση' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Συμπληρώστε το email και τον κωδικό πρόσβασης και πατήστε Σύνδεση.',
      )

      fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'ana@shop.gr' } })
      fireEvent.change(screen.getByLabelText('Κωδικός πρόσβασης'), { target: { value: 'wrongpass' } })
      fireEvent.click(screen.getByRole('button', { name: 'Σύνδεση' }))
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          'Το email και ο κωδικός πρόσβασης δεν ταιριάζουν. Ελέγξτε για λάθη και δοκιμάστε ξανά.',
        ),
      )
    })
  })
})

describe('SignInScreen colours and titles (spec 0096, AC-27)', () => {
  const login = api.loginPartner as jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    forgetChosenBeforeSignIn()
  })

  function submit(email = 'chef@volos.gr', password = 'longenough') {
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: email } })
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: password } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
  }

  const failing = (status?: number) => Object.assign(new Error('raw'), status ? { status } : {})

  it.each([undefined, 500, 503])('no answer (status %p) is yellow, not red, and keeps the email', async (status) => {
    login.mockRejectedValue(failing(status))
    render(<SignInScreen onSignedIn={jest.fn()} />)
    submit()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveClass('bg-warning-soft')
    expect(alert).not.toHaveClass('text-destructive')
    expect(screen.getByLabelText(/^Email/i)).toHaveValue('chef@volos.gr')
  })

  it.each([401, 429])('a refusal (%i) is red, not yellow, and keeps the email', async (status) => {
    login.mockRejectedValue(failing(status))
    render(<SignInScreen onSignedIn={jest.fn()} />)
    submit()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveClass('text-destructive')
    expect(alert).not.toHaveClass('bg-warning-soft')
    expect(screen.getByLabelText(/^Email/i)).toHaveValue('chef@volos.gr')
  })

  it('an ended session is told in blue, as a status and not an alert', () => {
    render(<SignInScreen onSignedIn={jest.fn()} notice="Your session ended. Sign in again." />)

    const notice = screen.getByText('Your session ended. Sign in again.').closest('[role="status"]')
    expect(notice).toHaveClass('bg-info-soft')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a first visit has no box at all', () => {
    render(<SignInScreen onSignedIn={jest.fn()} />)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
