/**
 * The drop off address, in two places: the order form (spec 0006: one search box, with a typed fallback
 * behind "Can't find it? Type it") and, `compact`, the saved customer dialog (spec 0005: search plus
 * the street and city fields; floor and doorbell are the dialog's own fields since spec 0016). Picking a search
 * result fills the address fields and the map point. The postal code has no box (spec 0096, AC-26): a result sets it,
 * a new typed street or town clears it.
 */
import React, { useEffect, useId, useRef, useState } from 'react'
import { Control, FieldValues, Path, useController, useFormContext, useFormState } from 'react-hook-form'
import {
  Button,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  Spinner,
} from '../../../admin-web-components'
import { MagnifyingGlass, MapPin, X } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../../ui-shared-utils'
import {
  ADDRESS_SEARCH_UNAVAILABLE,
  addressPinKey,
  addressSearchFailureKey,
  AddressSearchResult,
  searchAddresses,
} from '../utils/geocode'
import {
  composedFormattedAddress,
  distinctResults,
  resultLine,
  resultRows,
  streetWithNumber,
  townOf,
  typedHouseNumber,
} from '../utils/address'

// ── Component ─────────────────────────────────────────────────────────────────

type AddressFieldPrefix = 'pickup' | 'dropoff'

interface AddressSectionProps<T extends FieldValues> {
  control: Control<T>
  prefix: AddressFieldPrefix
  label: string
  // `?` = optional. Compact (the saved customer dialog, spec 0005): the typed fields always show.
  // Without it, the order form's search box and typed fallback.
  compact?: boolean
  // What the search box starts with, e.g. a saved customer's address when editing it.
  initialQuery?: string
  // The Town the typed fallback starts with when the form has none yet: the restaurant's own town.
  defaultTown?: string
  // Spec 0071: told after every pick, with the pin key of the address it filled (so the parent keeps the new point even
  // when it equals the old one, AC-6) and whether a typed house number was kept (the parent asks to check the pin, AC-2).
  onPick?: (pick: { pinKey: string; numberFromTyping: boolean }) => void
  // The sentence the parent shows at the pin, as a translation key. The search box drops its own copy of the same one.
  pinMessageKey?: string | null
}

export function AddressSection<T extends FieldValues>({
  control,
  prefix,
  label,
  compact = false,
  initialQuery = '',
  defaultTown = '',
  onPick,
  pinMessageKey = null,
}: AddressSectionProps<T>) {
  const { t } = useTranslation()
  const { setValue, getValues, getFieldState } = useFormContext<T>()
  const address = `${prefix}Address` as Path<T>
  const field = (name: string) => `${address}.${name}` as Path<T>
  const coord = (name: string) => `${prefix}${name.charAt(0).toUpperCase()}${name.slice(1)}` as Path<T>
  const searchId = useId()
  const streetErrorId = `${searchId}-street-error`

  // ── Geocoding search state ──────────────────────────────────────────────
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState<AddressSearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  // The error's translation key, translated where it is shown (row 47 review, finding 3).
  const [searchErrorKey, setSearchErrorKey] = useState<string | null>(null)
  const [showResults, setShowResults] = useState(false)
  // Row 283: after a failed search, Show on map fails the same way and says the same sentence above the map. Once is
  // enough, so the search box lets go of its copy (for good: it does not come back when the pin's line goes).
  // What the search brought opens under the button, which on a phone can be right above the fixed price bar: bring it into
  // view, or pressing Search would look like it did nothing. `nearest` moves nothing that already shows.
  const answerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // `?.`: test browsers have no scrollIntoView.
    if (results.length > 0 || searchErrorKey) answerRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [results, searchErrorKey])

  useEffect(() => {
    if (searchErrorKey && searchErrorKey === pinMessageKey) setSearchErrorKey(null)
  }, [searchErrorKey, pinMessageKey])

  // ── The order form's typed fallback ─────────────────────────────────────
  const [typing, setTyping] = useState(false)
  // The street, controlled here rather than by a FormField, so its ref (what an error focuses) can sit
  // on the search box while the typed fields are closed, and on the typed Street field once open.
  const street = useController({ control, name: field('streetAddress.0') })
  const streetState = useFormState({ control, name: field('streetAddress.0') })
  const streetError = getFieldState(field('streetAddress.0'), streetState).error
  const cityState = useFormState({ control, name: field('city') })
  const cityError = getFieldState(field('city'), cityState).error

  // Spec 0096 (AC-26): a new street or town typed by hand clears the postal code, because nobody sees it and an old
  // code must not go with a new address. "New" is the pin's own rule (addressPinKey), so the code goes exactly when the
  // pin does: a tap into a field, a space at the end or a capital letter keeps both.
  const typeAddress = (change: () => void) => {
    const keyBefore = addressPinKey(getValues(address))
    change()
    if (addressPinKey(getValues(address)) === keyBefore) return
    setValue(field('zipCode'), '' as any, { shouldDirty: true })
  }

  const openTyping = () => {
    setTyping(true)
    const town = getValues(field('city'))
    if (!String(town ?? '').trim() && defaultTown) {
      setValue(field('city'), defaultTown as any, { shouldDirty: true, shouldValidate: true })
    }
  }

  // Get price with no street: the sentence shows under the search box and the typed fields open (AC-10).
  // A missing town opens them too, since Town is only shown there.
  useEffect(() => {
    if (!compact && (streetError || cityError)) openTyping()
    // openTyping only reads the form, so it does not need to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact, streetError, cityError])

  const handleSearch = async () => {
    const q = query.trim()
    if (!q) return
    setIsSearching(true)
    setSearchErrorKey(null)
    setResults([])
    try {
      // Through the portal's own server to the co-op's address service (spec 0073, AC-1). The backend asks in Greek
      // first for everyone (spec 0071, AC-3; the stored text is shared with riders, admin and the restaurant, so the
      // language is not a display choice, decision 47.7). Ten asked for, five distinct kept (spec 0071, AC-4): the
      // service returns the same street several times.
      const data = await searchAddresses(q, 10)
      if (data.length === 0) setSearchErrorKey('address.noResults')
      setResults(distinctResults(data, 5))
      setShowResults(true)
    } catch (error) {
      // Spec 0073 (AC-3): one line for every search that got no usable answer, and in the order form the typed
      // fields open, so an order is never stuck on the search. The dialog shows its typed fields already.
      const key = addressSearchFailureKey(error)
      setSearchErrorKey(key)
      if (key === ADDRESS_SEARCH_UNAVAILABLE && !compact) openTyping()
    } finally {
      setIsSearching(false)
    }
  }

  const handleSelect = (r: AddressSearchResult) => {
    const a = r.address
    const road = (a.road ?? '').trim()
    const found = (a.house_number ?? '').trim()
    // Spec 0071 (AC-1): most Volos streets have no numbers on the map, so the number typed in the box (as it reads at
    // this moment, so "add 20, then pick" works) is kept when the result has none. Only with a street name.
    const typed = !found && road ? typedHouseNumber(query) : null
    const numberFromTyping = typed !== null
    // Greek order: the street name, then the number ("Iasonos 12").
    const streetLine = streetWithNumber(road, found || typed)
    const city = townOf(a)
    const postalCode = a.postcode ?? ''
    const countryCode = (a.country_code ?? '').toUpperCase()

    const set = (path: Path<T>, value: any) => setValue(path, value, { shouldValidate: true, shouldDirty: true })

    set(field('streetAddress.0'), streetLine)
    set(field('houseNumber'), '')
    set(field('city'), city)
    // The order form keeps no state (spec 0006); the dialog keeps what it kept before.
    set(field('state'), compact ? a.state ?? '' : '')
    set(field('zipCode'), postalCode)
    if (countryCode) set(field('countryCode'), countryCode)
    // AC-7, row 385: the full address is built from the fields. The service's own text names every district and region up to
    // the country, which filled a third of a phone's screen; it is used only for a place with no street.
    set(
      field('formattedAddress'),
      streetLine ? composedFormattedAddress(streetLine, city, postalCode) : r.display_name.trim(),
    )
    set(coord('Latitude'), parseFloat(r.lat))
    set(coord('Longitude'), parseFloat(r.lon))

    // AC-5: the box shows what was picked, "street number, town", so a kept number is visible.
    setQuery(resultLine(r, found || typed).main)
    setShowResults(false)
    setResults([])
    onPick?.({
      pinKey: addressPinKey({ streetAddress: [streetLine], city, zipCode: postalCode }),
      numberFromTyping,
    })
  }

  // In the order form the search box is the address, so Clear empties what the order would be sent to
  // (street, full text, postcode and map point; Town stays) and Get price then asks for one. Clearing only
  // the box would hide a kept address, after Change say, that Get price still prices. The dialog shows
  // its typed fields all the time, so there Clear only empties the box, as before.
  const handleClear = () => {
    setQuery('')
    setResults([])
    setShowResults(false)
    if (compact) return
    const set = (path: Path<T>, value: any) => setValue(path, value, { shouldDirty: true })
    set(field('streetAddress.0'), '')
    set(field('formattedAddress'), '')
    set(field('zipCode'), '')
    set(coord('Latitude'), 0)
    set(coord('Longitude'), 0)
  }

  // 48 px and 16 px text at every width (spec 0006, AC-3; spec 0096, AC-1).
  const control48 = 'h-12 text-base md:text-base'
  const searchShowsStreetError = !compact && streetError

  return (
    <div className="space-y-3">
      {/* Row 250: a label like every other field's in both places (the dialog's used to be an all capitals heading),
          tied to the search box so a screen reader names the box by it. On the order form the part's own heading
          already says the same word right above, so there it is for screen readers only. */}
      <label htmlFor={searchId} className={compact ? 'block text-sm font-medium leading-none' : 'sr-only'}>
        {label}
      </label>

      {/* ── Geocoding search ─────────────────────────────────────────────── */}
      <div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id={searchId}
              // While the typed fields are closed, an error on the street focuses this box.
              ref={compact || typing ? undefined : street.field.ref}
              type="text"
              placeholder={compact ? t('address.searchPlaceholder') : t('address.streetPlaceholder')}
              value={query}
              className={cn('pl-8 pr-12', control48)}
              aria-invalid={searchShowsStreetError ? true : undefined}
              aria-describedby={searchShowsStreetError ? streetErrorId : undefined}
              onChange={(e) => {
                setQuery(e.target.value)
                if (results.length > 0) setShowResults(true)
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearch())}
            />
            {query && (
              <button
                type="button"
                onClick={handleClear}
                // The button shows only an icon, so this is the name a screen reader says.
                aria-label={t('address.clearSearch')}
                className="absolute right-0 top-1/2 inline-flex size-12 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleSearch}
            disabled={isSearching || !query.trim()}
            className="inline-flex h-12 items-center gap-1.5 rounded-md border border-border-strong bg-background px-4 py-2 text-base font-medium shadow-sm transition-colors hover:bg-accent disabled:opacity-50"
          >
            {isSearching
              ? <Spinner label={t('address.searching')} />
              : <MagnifyingGlass className="h-4 w-4" />}
            {/* The dialog is narrower than the page: on a phone its button shows the glass alone, or the box would have
                no room for an address. The word stays for a screen reader. */}
            <span className={compact ? 'sr-only sm:not-sr-only' : undefined}>{t('address.search')}</span>
          </button>
        </div>

        {/* Results, in the page flow (they push content down rather than float, so nothing is clipped
            on a phone or in a scrolling dialog). */}
        <div ref={answerRef}>
          {showResults && results.length > 0 && (
            <ul className="relative mt-1 w-full rounded-md border bg-popover max-h-72 overflow-auto">
              {results.map((r) => (
                <li key={r.place_id}>
                  <button
                    type="button"
                    className="flex min-h-12 w-full items-center gap-3 break-words px-3 py-2 text-left text-base transition-colors hover:bg-accent"
                    onClick={() => handleSelect(r)}
                  >
                    <MapPin className="size-5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block">{resultRows(r).street}</span>
                      {resultRows(r).place ? (
                        <span className="block text-muted-foreground">{resultRows(r).place}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searchErrorKey && <p className="mt-1 text-base text-destructive">{t(searchErrorKey)}</p>}
        </div>
        {searchShowsStreetError && (
          <p id={streetErrorId} className="mt-1 text-base font-medium text-destructive">
            {String(streetError.message)}
          </p>
        )}
      </div>

      {compact ? (
        <div className="space-y-3">
          <FormField
            control={control}
            name={field('streetAddress.0')}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>{t('address.streetAndNumber')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('address.streetPlaceholder')}
                    className={control48}
                    {...f}
                    onChange={(event) => typeAddress(() => f.onChange(event))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name={field('city')}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>{t('address.city')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('address.cityPlaceholder')}
                    className={control48}
                    {...f}
                    onChange={(event) => typeAddress(() => f.onChange(event))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      ) : typing ? (
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor={`${searchId}-street`}>{t('address.streetAndNumber')}</Label>
            <Input
              id={`${searchId}-street`}
              ref={street.field.ref}
              name={street.field.name}
              value={street.field.value ?? ''}
              onChange={(event) => typeAddress(() => street.field.onChange(event))}
              onBlur={street.field.onBlur}
              placeholder={t('address.streetPlaceholder')}
              autoComplete="off"
              aria-invalid={streetError ? true : undefined}
              aria-describedby={streetError ? streetErrorId : undefined}
              className={control48}
            />
          </div>
          <FormField
            control={control}
            name={field('city')}
            render={({ field: f }) => (
              <FormItem>
                <FormLabel>{t('address.town')}</FormLabel>
                <FormControl>
                  <Input
                    autoComplete="off"
                    className={control48}
                    {...f}
                    onChange={(event) => typeAddress(() => f.onChange(event))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      ) : (
        <Button type="button" variant="link" className="h-12 px-0 text-base underline" onClick={openTyping}>
          {t('address.typeIt')}
        </Button>
      )}
    </div>
  )
}
