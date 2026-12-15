import { describe, expect, it } from 'vitest'
import { compareVersions } from './misc'
import { readSeedMode, seedModePayload, SEED_MODE_WEBAPI_VERSION, writeSeedMode } from './seedMode'

describe('helpers/seedMode/SEED_MODE_WEBAPI_VERSION', () => {
  it.each([
    ['2.15.1', false],
    ['2.9.0', false],
    ['2.16.0', true],
    ['2.16.2', true],
    ['2.17.0', true],
  ])('WebAPI %s supports seed mode -> %s', (version, expected) => {
    expect(compareVersions(version, SEED_MODE_WEBAPI_VERSION) >= 0).toBe(expected)
  })
})

describe('helpers/seedMode/readSeedMode', () => {
  it('keeps seed_mode (WebAPI >= 2.16.0)', () => {
    expect(readSeedMode({ category: 'a', seed_mode: true })).toEqual({ category: 'a', seed_mode: true })
  })

  it('maps skip_checking (WebAPI < 2.16.0) to seed_mode and drops skip_checking', () => {
    const result = readSeedMode({ skip_checking: true })
    expect(result).toEqual({ seed_mode: true })
    expect(result).not.toHaveProperty('skip_checking')
  })

  it('prefers seed_mode when both are present', () => {
    expect(readSeedMode({ seed_mode: false, skip_checking: true }).seed_mode).toBe(false)
  })

  it('leaves seed_mode undefined when neither is present', () => {
    expect(readSeedMode({ category: 'a' }).seed_mode).toBeUndefined()
  })
})

describe('helpers/seedMode/writeSeedMode', () => {
  it('sends only seed_mode when supported', () => {
    const result = writeSeedMode({ category: 'a', seed_mode: true }, true)
    expect(result).toEqual({ category: 'a', seed_mode: true })
    expect(result).not.toHaveProperty('skip_checking')
  })

  it('sends only skip_checking when not supported', () => {
    const result = writeSeedMode({ category: 'a', seed_mode: true }, false)
    expect(result).toEqual({ category: 'a', skip_checking: true })
    expect(result).not.toHaveProperty('seed_mode')
  })

  it.each([true, false])('does not lose the value of an untouched rule (round trip, supported=%s)', supported => {
    const fromServer = supported ? { seed_mode: true } : { skip_checking: true }
    expect(writeSeedMode(readSeedMode(fromServer), supported)).toEqual(fromServer)
  })
})

describe('helpers/seedMode/seedModePayload', () => {
  it('uses seedMode when supported', () => {
    expect(seedModePayload(true, true)).toEqual({ seedMode: true })
  })

  it('uses skip_checking when not supported', () => {
    expect(seedModePayload(true, false)).toEqual({ skip_checking: true })
  })
})
