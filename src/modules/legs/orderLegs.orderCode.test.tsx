// Row 241: each leg in OrderLegsCard (My Orders) and OrderLegsSection (the order page)
// shows its own 6-character order code (#<code>), never its full 25-character internal id.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { OrderLegsCard } from './OrderLegsCard'
import { OrderLegsSection } from './OrderLegsSection'
import { fetchOrderLegs } from '../../api/manualRequestApi'
import { groupHistory } from '../manual-request/utils/legs'
import { legFixture } from './legFixtures'

jest.mock('../../api/manualRequestApi', () => ({
  cancelDelivery: jest.fn(),
  createDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  fetchOrderLegs: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  requestQuote: jest.fn(),
}))

const LEG_1_ID = 'cly1112223334445556aaa111'
const LEG_2_ID = 'cly1112223334445556bbb222'

describe('Leg order codes in OrderLegsCard and OrderLegsSection (row 241)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
  })

  it('OrderLegsCard shows each leg\'s own 6-char order code beside "Leg N of M", never the full 25-char id', () => {
    const legs = [legFixture(LEG_1_ID, 1, { status: 'ACCEPTED' }), legFixture(LEG_2_ID, 2)]
    const order = groupHistory(legs).find((item) => item.kind === 'order')
    if (!order || order.kind !== 'order') throw new Error('expected grouped multi-leg order')

    render(<OrderLegsCard order={order} onChanged={jest.fn()} onCancelAll={jest.fn()} />)

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)

    expect(within(rows[0]).getByText(/Leg 1 of 2/)).toBeInTheDocument()
    expect(within(rows[0]).getByTestId('leg-order-code')).toHaveTextContent('#aaa111')

    expect(within(rows[1]).getByText(/Leg 2 of 2/)).toBeInTheDocument()
    expect(within(rows[1]).getByTestId('leg-order-code')).toHaveTextContent('#bbb222')

    expect(screen.queryByText(LEG_1_ID)).not.toBeInTheDocument()
    expect(screen.queryByText(LEG_2_ID)).not.toBeInTheDocument()
  })

  it('OrderLegsSection shows each leg\'s own 6-char order code beside "Leg N of M", never the full 25-char id', async () => {
    const legs = [legFixture(LEG_1_ID, 1, { status: 'ACCEPTED' }), legFixture(LEG_2_ID, 2)]
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs, missingLegNumbers: [] })

    render(<OrderLegsSection deliveryId={LEG_1_ID} version={0} onChanged={jest.fn()} />)

    const section = await screen.findByTestId('order-legs')
    const rows = within(section).getAllByRole('listitem')
    expect(rows).toHaveLength(2)

    expect(within(rows[0]).getByText(/Leg 1 of 2/)).toBeInTheDocument()
    expect(within(rows[0]).getByTestId('leg-order-code')).toHaveTextContent('#aaa111')

    expect(within(rows[1]).getByText(/Leg 2 of 2/)).toBeInTheDocument()
    expect(within(rows[1]).getByTestId('leg-order-code')).toHaveTextContent('#bbb222')

    expect(screen.queryByText(LEG_1_ID)).not.toBeInTheDocument()
    expect(screen.queryByText(LEG_2_ID)).not.toBeInTheDocument()
  })
})
