// For a test that fakes useListManualRequestDeliveriesQuery: the real hook says with each answer what was asked for it
// (spec 0097), and My Orders takes no answer without that. This puts it on the test's own answer.
type Asked = { state?: string; search?: string; page?: number }

export function answeringAsAsked(value: { data?: object; [key: string]: unknown }) {
  // One object per question, as the real hook holds it: the page watches the answer's identity.
  const made = new Map<string, unknown>()
  return (options: Asked) => {
    const asked = { state: options.state, search: options.search, page: options.page }
    const key = JSON.stringify(asked)
    if (!made.has(key)) made.set(key, value.data ? { ...value.data, asked } : undefined)
    return { ...value, data: made.get(key) }
  }
}
