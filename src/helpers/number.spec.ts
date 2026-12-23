import { expect, test } from 'vitest'
import { formatPercent, formatRawNumber, toPrecision, safeDiv } from './number'

describe('helpers/number', () => {
  test('toPrecision', () => {
    expect(toPrecision(0, 3)).toBe('0.00')
    expect(toPrecision(0.1, 3)).toBe('0.10')

    expect(toPrecision(1, 3)).toBe('1.00')

    expect(toPrecision(10, 3)).toBe('10.0')
    expect(toPrecision(10, 2)).toBe('10')
    expect(toPrecision(10, 1)).toBe('10')

    expect(toPrecision(99.99, 3)).toBe('99.9')

    expect(toPrecision(100, 3)).toBe('100')
  })

  test.each([
    [99.9999, 3, '99.9'],
    [9.9996, 3, '9.99'],
    [5.9999, 3, '5.99'],
    [999.9999, 3, '999'],
    [9.96, 1, '9'],
  ])('toPrecision(%s, %s) cuts digits instead of rounding up', (value, precision, expected) => {
    expect(toPrecision(value, precision)).toBe(expected)
  })

  test.each([
    [0.57 * 100, '57.0'], // 56.99999999999999
    [0.29 * 100, '29.0'], // 28.999999999999996
  ])('toPrecision(%s, 3) ignores floating point errors', (value, expected) => {
    expect(toPrecision(value, 3)).toBe(expected)
  })

  test('formatPercent', () => {
    expect(formatPercent(0)).toBe('0.00 %')
    expect(formatPercent(0.1)).toBe('10.0 %')
    expect(formatPercent(1)).toBe('100 %')

    expect(formatPercent(0.999942870757758)).toBe('99.9 %')
    expect(formatPercent(0.999996)).toBe('99.9 %')
    expect(formatPercent(0.99999999)).toBe('99.9 %')
  })

  test.each([
    [1234567.89, ',', '.', '1,234,567.89'],
    [1234567.89, ' ', '.', '1 234 567.89'],
    [1234567.89, ' ', ',', '1 234 567,89'],
    [1234567, ',', '.', '1,234,567'],
    [0, ',', '.', '0'],
    [-1234567.89, ',', '.', '-1,234,567.89'],
    [1e21, ',', '.', '1,000,000,000,000,000,000,000'],
    [1e-7, ',', '.', '0.0000001'],
  ])('formatRawNumber(%s, %s, %s)', (value, thousandsSeparator, decimalSeparator, expected) => {
    expect(formatRawNumber(value, thousandsSeparator, decimalSeparator)).toBe(expected)
  })

  test('safeDiv', () => {
    expect(safeDiv(1, 1)).toBe(1)
    expect(safeDiv(0, 1)).toBe(0)
    expect(safeDiv(1, 0)).toBe(0)
    expect(safeDiv(0, 0)).toBe(0)
    expect(safeDiv(10, 10)).toBe(1)
  })
})
