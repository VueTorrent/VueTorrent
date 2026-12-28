export class Comparator<T = any> {
  asc: (a: T, b: T) => number
  desc = (a: T, b: T) => -this.asc(a, b)

  constructor(asc: (a: T, b: T) => number) {
    this.asc = asc
  }

  compare(v1: T, v2: T, isAsc: boolean) {
    if (isAsc) {
      return this.asc(v1, v2)
    } else {
      return this.desc(v1, v2)
    }
  }
}

export function isObjectEqual(a: any, b: any) {
  return _isObjectEqual(a, b, 0)
}

function _isObjectEqual(a: any, b: any, recurseCount: number = 0) {
  if (typeof a !== 'object' && typeof b !== 'object' && a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false

  // Sets have no own enumerable keys, so the key comparison below would call
  // any two Sets (or a Set and the `{}` it becomes after a JSON round-trip)
  // equal regardless of their contents.
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) return false
    for (const value of a) {
      if (!b.has(value)) return false
    }
    return true
  }

  // Maps have no own enumerable keys either, so the key comparison below would call
  // any two Maps (or a Map and `{}`) equal regardless of their entries.
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false
    for (const [key, value] of a) {
      if (!b.has(key) || !_isObjectEqual(value, b.get(key), recurseCount + 1)) return false
    }
    return true
  }

  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  if (recurseCount > 25) {
    console.warn('isObjectEqual: recursion limit reached')
    return false
  }

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !_isObjectEqual(a[key], b[key], recurseCount + 1)) return false
  }

  return true
}

const comparators = {
  numeric: new Comparator((a: number, b: number) => a - b),
  invertedNumeric: new Comparator((a: number, b: number) => b - a),
  text: new Comparator((a: string, b: string) => a.localeCompare(b)),
  boolean: new Comparator((a: boolean, b: boolean) => (a === b ? 0 : a ? 1 : -1)),
  date: new Comparator((a: Date, b: Date) => a.getTime() - b.getTime()),

  /**
   * Compare strings while grouping numeric values.
   *
   * Chunks that compare equal without being identical (`01` vs `1`, or a composed
   * vs decomposed `é`, which `localeCompare` also calls equal) must not end the
   * comparison: later chunks still decide, and if nothing else does, the first such
   * chunk breaks the tie so two different strings are never equal and the order
   * does not depend on the input arrangement.
   */
  textWithNumbers: new Comparator((a: string, b: string) => {
    const pattern = /(\d+)/
    const as = a.split(pattern)
    const bs = b.split(pattern)
    let tieBreak = 0
    for (let i = 0; i < Math.min(as.length, bs.length); i++) {
      if (as[i] === bs[i]) continue

      if (i % 2 === 1) {
        const diff = +as[i] - +bs[i]
        if (diff !== 0 && !Number.isNaN(diff)) return diff
        if (Number.isNaN(diff)) {
          // Both chunks overflow to Infinity, so Infinity - Infinity is NaN.
          // Compare the exact integer values instead: stripped of leading
          // zeros, a longer chunk is larger, and equal lengths compare
          // lexicographically.
          const aNum = as[i].replace(/^0+/, '')
          const bNum = bs[i].replace(/^0+/, '')
          if (aNum.length !== bNum.length) return aNum.length - bNum.length
          if (aNum !== bNum) return aNum < bNum ? -1 : 1
        }
      } else {
        const diff = as[i].localeCompare(bs[i])
        if (diff !== 0) return diff
      }

      if (tieBreak === 0) tieBreak = as[i] < bs[i] ? -1 : 1
    }
    return as.length - bs.length || tieBreak
  }),

  /** Compare common length like numeric, then prioritize shorter length */
  arrayNumeric: new Comparator((a: number[], b: number[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const diff = a[i] - b[i]
      if (diff) return diff
    }
    return a.length - b.length
  }),

  /** Compare common length like text, then prioritize shorter length */
  arrayText: new Comparator((a: string[], b: string[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const diff = a[i].localeCompare(b[i])
      if (diff) return diff
    }
    return a.length - b.length
  }),

  /** Like `arrayText`, but two different strings are never equal. */
  arrayTextStrict: new Comparator((a: string[], b: string[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] === b[i]) continue

      const diff = a[i].localeCompare(b[i])
      if (diff) return diff
      return a[i] < b[i] ? -1 : 1
    }
    return a.length - b.length
  }),
}

export default comparators
