export function jsonSerialize(state: Record<string, any>): string {
  return JSON.stringify(state, (_key, value) => (value instanceof Set ? { type: '__special__set', value: [...value] } : value))
}

function reviveSets(value: any): any {
  if (Array.isArray(value)) {
    return value.map(reviveSets)
  }
  if (typeof value === 'object' && value !== null) {
    if (value.type === '__special__set' && Array.isArray(value.value)) {
      return new Set(value.value.map(reviveSets))
    }
    for (const [k, v] of Object.entries(value)) {
      value[k] = reviveSets(v)
    }
  }
  return value
}

export function jsonDeserialize(value: string): Record<string, any> {
  return reviveSets(JSON.parse(value))
}

/** Parse a persisted state. Anything that is not a JSON object is treated as no state. */
export function parsePersistedObject(value: string): Record<string, any> {
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}
