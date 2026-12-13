import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useForm, FormProvider, type UseFormReturn } from 'react-hook-form'
import { AddressSection } from './AddressSection'

// Row 250 review, ruling 1: the number once rule is for showing a stored address, never for writing one. Picking a
// search result writes the street line that is saved and sent to the rider, so a road whose name ends in the same
// word as its house number ("Πάροδος 3" at number 3) keeps that number.

const parodosResult = {
  place_id: 2501,
  display_name: 'Πάροδος 3, 3, Βόλος, 38221, Ελλάδα',
  lat: '39.3611',
  lon: '22.9433',
  address: { road: 'Πάροδος 3', house_number: '3', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
}

function Wrapper({ compact, onForm }: { compact: boolean; onForm: (m: UseFormReturn<any>) => void }) {
  const methods = useForm({
    defaultValues: {
      dropoffAddress: {
        streetAddress: [''],
        houseNumber: '',
        city: '',
        state: '',
        zipCode: '',
        countryCode: '',
        formattedAddress: '',
      },
      dropoffLatitude: undefined,
      dropoffLongitude: undefined,
    },
  })
  React.useEffect(() => {
    onForm(methods)
  }, [methods, onForm])
  return (
    <FormProvider {...methods}>
      <AddressSection control={methods.control as any} prefix="dropoff" label="Address" compact={compact} initialQuery="Πάροδος 3 3" />
    </FormProvider>
  )
}

describe('AddressSection pick keeps a number equal to the street name\'s last word (row 250 ruling 1)', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
  })

  it.each([
    ['the order form', false],
    ['the saved customer dialog', true],
  ])('in %s, picking "Πάροδος 3" at number 3 saves the street line "Πάροδος 3 3"', async (_where, compact) => {
    // Spec 0073 (row 240): the search goes through the partner proxy to the co-op's own address service, which
    // answers in the backend's envelope, read as text by the request helper.
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify({ error: false, result: [parodosResult] })),
    })
    const box: { form?: UseFormReturn<any> } = {}
    render(<Wrapper compact={compact} onForm={(m) => {
      box.form = m
    }} />)

    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: /Βόλος/ }))

    await waitFor(() => expect(box.form!.getValues('dropoffAddress.streetAddress.0')).toBe('Πάροδος 3 3'))
    expect(box.form!.getValues('dropoffAddress.houseNumber')).toBe('')
  })
})
