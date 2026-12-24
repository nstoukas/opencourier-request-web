// Row 401 (R2-4): a message that fails grows by its reason and Try again, so the list scrolls to its end then too.
import React from 'react'
import { render } from '@testing-library/react'
import { Conversation, type Outgoing } from './Conversation'

const item = (state: Outgoing['state']): Outgoing => ({ clientMessageId: 'm-1', body: 'Hello', deliveryId: null, state })

it('scrolls to the end again when a message on its way fails, with no new message', () => {
  const scroll = jest.fn()
  // jsdom has no scrollIntoView of its own.
  Element.prototype.scrollIntoView = scroll
  const shown = (pending: Outgoing[]) => (
    <Conversation
      messages={[]}
      loading={false}
      failedToLoad={false}
      pending={pending}
      text=""
      aboutDeliveryId={null}
      onTextChange={jest.fn()}
      onRemoveOrder={jest.fn()}
      onSubmit={jest.fn()}
      onRetry={jest.fn()}
    />
  )
  const view = render(shown([item('sending')]))
  scroll.mockClear()

  view.rerender(shown([item('sending')]))
  expect(scroll).not.toHaveBeenCalled()

  view.rerender(shown([item('failed')]))
  expect(scroll).toHaveBeenCalledWith({ block: 'end' })
})
