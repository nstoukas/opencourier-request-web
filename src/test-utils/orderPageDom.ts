// How a test reads the order's page (spec 0096): the steps, and the closed More box's label and value lines.
import { screen } from '@testing-library/react'

export type ShownStep = {
  // done, current, todo or failed.
  state: string
  // The step's name with what a screen reader hears after it ("Picked up, done").
  words: string
  // The time beside it, or null when the step shows none.
  time: string | null
}

export function shownSteps(): ShownStep[] {
  const list = screen.queryByTestId('order-steps')
  if (!list) return []
  return Array.from(list.querySelectorAll('li')).map((li) => {
    const texts = li.children[1]!.children
    return {
      state: li.getAttribute('data-state') ?? '',
      words: texts[0]!.textContent ?? '',
      time: texts[1]?.textContent ?? null,
    }
  })
}

// The step of this name, whatever the screen reader words after it.
export function stepNamed(name: string): ShownStep | undefined {
  return shownSteps().find((step) => step.words.split(',')[0] === name)
}
