export enum ManualRequestPackageSize {
  SMALL = 'SMALL',
  MEDIUM = 'MEDIUM',
  LARGE = 'LARGE',
}

export interface ManualRequestAddressInput {
  streetAddress: string[]
  city: string
  state: string
  zipCode: string
  countryCode: string
  houseNumber?: string
  /** Single-line human-readable address for APIs that store a formatted string. */
  formattedAddress?: string | null
}

/** Builds a display line from structured fields (house + street · city, state · zip country). */
export function buildManualRequestFormattedAddress(
  a: {
    streetAddress?: string[] | null
    city?: string | null
    state?: string | null
    zipCode?: string | null
    countryCode?: string | null
    houseNumber?: string | null
  },
): string {
  const street = (a.streetAddress?.[0] ?? '').trim()
  const house = (a.houseNumber ?? '').trim()
  // Row 280: the number is always kept. "25 Μαρτίου" at number 25 starts with its own number, so leaving out a number the
  // street seems to hold lost a real one. A repeat ("12 12 Iasonos") is fine, a missing number is not.
  const line1 = [house, street].filter(Boolean).join(' ')
  // Not in the Greek order the order page shows (decision 47.8): this text is SENT and stored as the
  // delivery's and the saved customer's formattedAddress, which geocoding, riders, admin and the customer
  // search read, so it stays exactly as before row 47 (row 47 review, ruling 6).
  const cityState = [a.city?.trim(), a.state?.trim()].filter(Boolean).join(', ')
  const zipCountry = [a.zipCode?.trim(), a.countryCode?.trim()].filter(Boolean).join(' ')
  return [line1, cityState, zipCountry].filter(Boolean).join(', ')
}

export interface ManualRequestQuoteInput {
  partnerId?: string
  /** Backend field for full pickup display (mirrors persisted `pickupLocationFormattedAddress`). */
  pickupLocationFormattedAddress?: string | null
  /** Backend field for full dropoff display (mirrors persisted `dropoffLocationFormattedAddress`). */
  dropoffLocationFormattedAddress?: string | null
  pickupName: string
  pickupPhoneNumber: string
  pickupBusinessName: string
  pickupNotes?: string | null
  pickupAddress: ManualRequestAddressInput
  pickupLatitude: number
  pickupLongitude: number
  pickupReadyAt?: string | null
  pickupDeadlineAt?: string | null
  dropoffName: string
  dropoffPhoneNumber: string
  dropoffBusinessName?: string | null
  dropoffNotes?: string | null
  /** The note the rider app shows: only the restaurant's note (spec 0016). */
  dropoffSellerNotes?: string | null
  /** The floor and the name on the doorbell, in their own fields (spec 0016). Sent with the delivery only. */
  dropoffFloor?: string | null
  dropoffDoorbell?: string | null
  dropoffAddress: ManualRequestAddressInput
  dropoffLatitude: number
  dropoffLongitude: number
  dropoffReadyAt?: string | null
  dropoffDeadlineAt?: string | null
  packageDescription?: string | null
  packageSize?: ManualRequestPackageSize | null
  orderReference?: string | null
  orderTotalValue?: number | null
  metadata?: Record<string, unknown> | null
}

export interface ManualRequestOrderItemInput {
  name: string
  quantity: number
  size?: string
  // Spec 0028: a drink or a side; absent means neither.
  kind?: 'DRINK' | 'SIDE'
  dimensions?: {
    length: number
    height: number
    depth: number
  }
  price?: number
  weight?: number
  vatPercentage?: number
}

export interface ManualRequestDeliveryInput extends ManualRequestQuoteInput {
  quoteId: string
  // Spec 0043: the box size the restaurant picked; the backend maps it to box units.
  boxSize?: ManualRequestPackageSize
  idempotencyKey?: string
  orderItems?: ManualRequestOrderItemInput[]
  // Spec 0046 (AC-2): "leg 1 of 2" of an order sent in more than one box. Both absent for one box.
  legNumber?: number
  legCount?: number
}

// ─── Partner API delivery types (nested structure returned by partner endpoints) ──

export interface PartnerDeliveryCourierDto {
  id?: string | null
  firstName?: string | null
  lastName?: string | null
  phoneNumber?: string | null
  vehicleType?: string | null
}

export interface PartnerDeliveryPickupDto {
  id: string
  latitude: number | null
  longitude: number | null
  formattedAddress: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  street?: string | null
  city: string | null
  state: string | null
  zipCode?: string | null
  countryCode?: string | null
  stateCode?: string | null
  houseNumber?: string | null
  pickupName: string
  pickupPhoneNumber: string
  pickupBusinessName: string
  pickupNotes: string | null
  pickupTypes?: string[]
}

export interface PartnerDeliveryDropoffDto {
  id: string
  latitude: number | null
  longitude: number | null
  formattedAddress: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  street?: string | null
  city: string | null
  state: string | null
  zipCode?: string | null
  countryCode?: string | null
  stateCode?: string | null
  houseNumber?: string | null
  dropoffName: string
  dropoffPhoneNumber: string
  dropoffBusinessName: string | null
  dropoffNotes: string | null
  dropoffSellerNotes?: string | null
  dropoffFloor?: string | null
  dropoffDoorbell?: string | null
}

export interface PartnerDeliveryOrderItemDto {
  name: string
  quantity: number
  size?: string
  // Spec 0028: a drink or a side; absent on unmarked items and on orders sent before row 103.
  kind?: 'DRINK' | 'SIDE'
}

export interface PartnerDeliveryDto {
  id: string
  quoteId?: string | null
  status: string
  pickup?: PartnerDeliveryPickupDto | null
  dropoff?: PartnerDeliveryDropoffDto | null
  courier?: PartnerDeliveryCourierDto | null
  orderReference: string | null
  currencyCode: string
  totalCost: number | null
  // Spec 0112 (AC-19): the harsh weather supplement inside totalCost, in cents, all of it the rider's; 0 when none, and
  // for a leg made by a split. Absent from an older server.
  weatherFee?: number
  fee?: number | null
  tips?: number
  totalCompensation?: number | null
  createdAt: string
  pickupReadyAt: string | null
  // Spec 0023: the restaurant's current ready promise, and when it marked the food ready.
  readyAt: string | null
  foodReadyAt: string | null
  pickupDeadlineAt: string | null
  dropoffEta: string | null
  dropoffReadyAt: string | null
  dropoffDeadlineAt: string | null
  deliverableAction?: string | null
  undeliverableAction?: string | null
  undeliverableReason?: string | null
  orderTotalValue?: number | null
  orderItems?: PartnerDeliveryOrderItemDto[]
  customerNotes?: unknown[] | null
  idempotencyKey?: string | null
  externalStoreId?: string | null
  externalUserInfo?: unknown | null
  externalId?: string | null
  requiresId?: boolean | null
  deliveryQuoteId?: string | null
  // Spec 0046 (AC-6): "leg 1 of 2" of an order sent in more than one box; null (or absent, from an older
  // server) for a single delivery.
  legNumber?: number | null
  legCount?: number | null
  // Spec 0047 (AC-8, AC-10): SPLIT when a rider found the order did not fit one box and dispatch split it
  // at pickup (this leg is one of the pieces); LEFT when the rider left it unsplit after the time limit
  // (the order was cancelled for the restaurant to send again). Null or absent otherwise, or from an
  // older server.
  splitOutcome?: 'SPLIT' | 'LEFT' | null
  // Row 243 (spec 0015, AC-5): who asked for the cancel, from which status, and when. All null when the order was
  // never cancelled, and absent from a server older than row 243, hence optional.
  cancelledBy?: 'RESTAURANT' | 'CUSTOMER' | 'COOP' | null
  cancelledFromStatus?: string | null
  cancelledAt?: string | null
  // Row 386: what happened to food a rider had picked up before the cancel; null until recorded. Absent from an older server.
  foodOutcome?: 'RETURNED' | 'NOT_RETURNED' | null
  // Row 348: a rider has picked the food up, now or before the order was given to another rider. Absent from an older server.
  foodLeftShop?: boolean
  // Row 387: whether a rider ever took this order. Sent on one order's own answer, not in lists; absent from an older server.
  hadRider?: boolean
  // Row 243 (spec 0015, AC-6): what this restaurant was charged for the cancel, the amount in cents. Null when it was
  // not charged; absent from an older server.
  partnerCharge?: PartnerDeliveryChargeDto | null
  // Spec 0110 (AC-16): the charge for the cancel that the co-op took back, the amount in cents. `partnerCharge` is then
  // null. Null when none was taken back; absent from an older server.
  waivedCharge?: PartnerWaivedChargeDto | null
  // Spec 0078 (AC-5): when the customer's details were erased from this order; null while they are held, absent from an
  // older server. Once set, the customer's fields are empty and only the town of the address is left.
  customerErasedAt?: string | null
}

// Row 243: the backend's `DeliveryPartnerChargeDto`. `reason` is CANCELLATION today (the backend reads only that).
export interface PartnerDeliveryChargeDto {
  amount: number
  currencyCode: string
  reason: string
}

// Spec 0110: the backend's `DeliveryWaivedChargePartnerDto`. It never says who took the charge back, or why.
export interface PartnerWaivedChargeDto {
  amount: number
  currencyCode: string
}

// Spec 0046 (AC-3, AC-6): GET /deliveries/:id/order-legs, the legs of one order and the ones never sent.
export interface PartnerOrderLegsDto {
  legs: PartnerDeliveryDto[]
  missingLegNumbers: number[]
}

// Row 247: GET /deliveries/:id/product-reports, one report this restaurant sent on this order (newest first,
// at most 50). The admin's resolution text is never sent to the restaurant (row 247 backend review).
export interface PartnerProductReportDto {
  id: string
  kind: 'WRONG_ITEM' | 'MISSING_ITEM'
  itemName: string | null
  note: string | null
  // When it was sent.
  createdAt: string
  resolved: boolean
  resolvedAt: string | null
}

export interface PartnerPaginationDto {
  perPage: number
  totalItems: number
  totalPages: number
  currentItems: number
  currentPage: number
  prevPage: number | null
  nextPage: number | null
}

// Spec 0097: the two tabs of My Orders. `open` is an order not delivered, cancelled or failed.
export type PartnerDeliveryState = 'open' | 'ended'

export interface PartnerDeliveryPaginatedDto {
  data: PartnerDeliveryDto[]
  pagination?: PartnerPaginationDto
  // Spec 0017: how many days back the list reaches for ended orders (open ones always show).
  historyDays?: number
  // Spec 0097: how many orders the search finds in each tab (all of them without a search).
  counts?: Record<PartnerDeliveryState, number>
}

export interface ManualRequestUpdateDeliveryInput {
  // Row 168 (decision 168.2): a time left out (undefined) keeps the stored one; null clears it.
  // Row 178: the reference and both notes too are sent only when the restaurant changed them; a left out one keeps
  // the stored value. The edit never sends the drop off point or a verification rule (the dialog has no control for
  // either), so the server keeps those as stored.
  deliveryId: string
  orderReference?: string
  pickupNotes?: string
  pickupReadyAt?: string | null
  pickupDeadlineAt?: string | null
  dropoffNotes?: string
  dropoffReadyAt?: string | null
  dropoffDeadlineAt?: string | null
}

export interface ManualRequestQuoteDto {
  id: string
  quoteRangeFrom: number
  quoteRangeTo: number
  // Spec 0112 (AC-19): the harsh weather supplement inside the price, in cents; 0 when none, absent from an older server.
  weatherFee?: number
  currency: string
  duration: number
  distance: number
  distanceUnit: string
  expiresAt: string | null
  dropoffEta: string | null
  createdAt: string
}

/** GET /api/partner/v1/partner/profile → `pickupAddress`. Mirrors PickupAddressPartnerDto:
 *  it exposes `street` + `houseNumber` and has NO `addressLine1`. */
export interface PartnerPickupAddressDto {
  street: string | null
  houseNumber: string | null
  city: string | null
  state: string | null
  zipCode: string | null
  countryCode: string
  latitude: number
  longitude: number
  formattedAddress: string | null
}

/** GET /api/partner/v1/partner/profile. Read-only: there is no partner-side write endpoint,
 *  because only a system admin may change a restaurant's details. */
// Spec 0029 (AC-7): busy mode, a pause and an admin's disable, read from the restaurant's profile.
export interface PartnerAvailability {
  busyExtraMinutes: number | null
  pausedUntil: string | null
  disabledAt: string | null
  disabledReason: string | null
  acceptingOrders: boolean
  notAcceptingReason: string | null
  // The same sentence by code (a key of `server.error`) and its values (spec 0054), for the reader's
  // language. Optional: an older backend does not send them, and the English above shows then.
  notAcceptingCode?: string | null
  notAcceptingParams?: Record<string, unknown> | null
}

// Spec 0030 (AC-6): the restaurant's own record, naming no rider.
export interface WaitRecord {
  days: number
  orderCount: number
  waitSamples: number
  averageWaitMinutes: number | null
  lateShare: number | null
  prepSamples: number
  medianPrepMinutes: number | null
  usualPrepMinutes: number
}

export interface PartnerProfileDto {
  name: string
  phoneNumber: string | null
  // Spec 0023: the minutes the restaurant usually needs; the order form's Ready in starts on it.
  usualPrepMinutes?: number | null
  pickupAddress: PartnerPickupAddressDto | null
  availability?: PartnerAvailability
}

