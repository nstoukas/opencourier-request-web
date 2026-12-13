import { COOP_MAP_ATTRIBUTION } from './mapAttribution'

describe('mapAttribution (spec 0077, AC-6)', () => {
  it('credits OpenStreetMap contributors and Protomaps with their links', () => {
    const container = document.createElement('div')
    container.innerHTML = COOP_MAP_ATTRIBUTION

    const links = Array.from(container.querySelectorAll('a'))
    expect(links).toHaveLength(2)

    expect(links[0].textContent).toBe('© OpenStreetMap contributors')
    expect(links[0].getAttribute('href')).toBe('https://www.openstreetmap.org/copyright')

    expect(links[1].textContent).toBe('Protomaps')
    expect(links[1].getAttribute('href')).toBe('https://protomaps.com')

    expect(container.textContent).toBe('© OpenStreetMap contributors · Protomaps')
  })
})
