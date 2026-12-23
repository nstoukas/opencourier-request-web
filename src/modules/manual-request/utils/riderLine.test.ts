// What the restaurant reads about an order's rider, in the Rider section and the legs list alike.
import { createI18n } from '../../../i18n/createI18n'
import { riderLine } from './riderLine'

const t = createI18n('en').t
const rider = (firstName: string | null, lastName: string | null) => ({ id: 'c-9', firstName, lastName }) as any
const line = (status: string, courier: unknown) => riderLine({ status, courier: courier as any }, t)

describe('riderLine', () => {
  it('is the rider\'s name, with whichever parts are on file', () => {
    expect(line('ACCEPTED', rider('Maria', 'P'))).toBe('Maria P')
    expect(line('ACCEPTED', rider('Maria', null))).toBe('Maria')
    expect(line('DROPPED_OFF', rider(null, 'P'))).toBe('P')
  })

  it.each(['ACCEPTED', 'DROPPED_OFF', 'CANCELED'])('is "Assigned" for a rider with no name (%s), never the id', (status) => {
    expect(line(status, rider(null, null))).toBe('Assigned')
    expect(line(status, rider(' ', ''))).toBe('Assigned')
  })

  it.each(['CREATED', 'ASSIGNING_COURIER', 'ON_THE_WAY'])('says one may still come while %s', (status) => {
    expect(line(status, null)).toBe('No rider yet')
    expect(line(status, undefined)).toBe('No rider yet')
  })

  it.each(['DROPPED_OFF', 'CANCELED', 'FAILED'])('says none once %s', (status) => {
    expect(line(status, null)).toBe('No rider')
  })
})
