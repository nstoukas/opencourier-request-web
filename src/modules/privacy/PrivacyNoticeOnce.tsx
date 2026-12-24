import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../admin-web-components'
import { fetchRestaurantNotice, type RestaurantNotice } from '../../api/privacyNoticeApi'
import { useFormat } from '../../i18n/useFormat'
import { NoticeText } from './NoticeText'

// The browser remembers the last version it showed under this key (AC-24); the server keeps no record of who read it.
// The restaurants' notice lists it among what the portal keeps in the browser.
const PRIVACY_SEEN_KEY = 'oc_privacy_seen'

// The order form: a notice must never cover a form being filled in, and this page is one big form. On the notice's own
// page it would only repeat what is already on screen.
const NOT_ON_PAGES = ['/manual-request', '/privacy']

function seenVersion(): string | null {
  try {
    return window.localStorage.getItem(PRIVACY_SEEN_KEY)
  } catch {
    // Storage blocked (a private window): the notice then shows each visit, which is better than never.
    return null
  }
}

// Spec 0078 (AC-24): after the co-op approves the restaurants' notice for the first time, or approves a version with
// "Show this to everyone again", the signed in restaurant sees it once, on its own. One tap closes it. Never on the order
// form, never over a dialog that is open, never a draft. Checked again on each page change, so a restaurant that was on
// the form sees it on the next page.
export function PrivacyNoticeOnce() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { date } = useFormat()
  const router = useRouter()
  const [notice, setNotice] = useState<RestaurantNotice | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let current = true
    fetchRestaurantNotice()
      .then((answer) => {
        if (current) setNotice(answer)
      })
      // Nothing to show when it can't be read; the footer link still leads to it.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    if (!notice?.showVersion || notice.isDraft || open) return
    if (seenVersion() === notice.showVersion) return
    if (NOT_ON_PAGES.includes(router.pathname)) return
    // Another dialog open (an edit, a cancel, a saved customer): wait for the next page. The cancel and delete
    // confirmations are alert dialogs, a role of their own.
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
    // Someone typing in a box on this page (a product report, a search): never cover a form being filled in.
    if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return
    setOpen(true)
  }, [notice, router.pathname, open])

  const close = () => {
    if (notice?.showVersion) {
      try {
        window.localStorage.setItem(PRIVACY_SEEN_KEY, notice.showVersion)
      } catch {
        // Storage blocked: closing still closes it for this visit.
      }
    }
    setOpen(false)
    setNotice(null)
  }

  if (!notice) return null
  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? close() : undefined)}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('privacy.once.title')}</DialogTitle>
          {notice.approvedAt ? (
            <DialogDescription>{t('privacy.approved', { date: date(notice.approvedAt) })}</DialogDescription>
          ) : null}
        </DialogHeader>
        <NoticeText markdown={notice.content} />
        {/* Pinned to the dialog's bottom edge, so one tap closes it wherever the reader has scrolled to.
            -bottom-6: sticky counts from inside the dialog's 24 px padding, so the bar is pulled down by that much. */}
        <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 border-t bg-background p-4">
          <Button type="button" size="xl" className="w-full" onClick={close}>
            {t('privacy.once.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
