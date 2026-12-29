import { beforeEach, describe, expect, test, vi } from 'vitest'
import { backend } from './backend'

const get = vi.hoisted(() => vi.fn())

vi.mock('axios', () => ({ default: { create: () => ({ get }) } }))

beforeEach(() => {
  get.mockReset()
})

describe('services/backend ping', () => {
  test('is pending until the backend answers', async () => {
    let answer!: (res: { data: string }) => void
    get.mockReturnValue(new Promise(resolve => (answer = resolve)))

    const ping = backend.ping()
    expect(backend.status).toBe('pending')
    expect(backend.isUp).toBe(false)

    answer({ data: 'pong' })
    await ping
    expect(backend.status).toBe('success')
    expect(backend.isUp).toBe(true)
  })

  test('stays up while pinging again', async () => {
    get.mockResolvedValue({ data: 'pong' })
    await backend.ping()

    get.mockRejectedValue(new Error('Not Found'))
    const ping = backend.ping()
    expect(backend.status).toBe('pending')
    expect(backend.isUp).toBe(true)

    await ping
    expect(backend.status).toBe('fail')
    expect(backend.isUp).toBe(false)
  })

  test('fails when the request is rejected', async () => {
    get.mockRejectedValue(new Error('Not Found'))

    await expect(backend.ping()).resolves.toBe(false)
    expect(backend.status).toBe('fail')
  })

  test('fails when something else than the backend answers', async () => {
    get.mockResolvedValue({ data: '<!DOCTYPE html>' })

    await expect(backend.ping()).resolves.toBe(false)
    expect(backend.status).toBe('fail')
  })
})

describe('services/backend read', () => {
  test('returns error when backend is down', async () => {
    get.mockRejectedValueOnce(new Error('down'))
    await backend.ping()

    await expect(backend.read('k')).resolves.toEqual({ status: 'error' })
  })

  test('returns found when key holds a string value', async () => {
    get.mockResolvedValueOnce({ data: 'pong' })
    await backend.ping()

    get.mockResolvedValueOnce({ data: { k: '{"a":1}' } })
    await expect(backend.read('k')).resolves.toEqual({ status: 'found', value: '{"a":1}' })
  })

  test('returns missing on 404 or null/absent key value', async () => {
    get.mockResolvedValueOnce({ data: 'pong' })
    await backend.ping()

    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(backend.read('k')).resolves.toEqual({ status: 'missing' })

    get.mockResolvedValueOnce({ data: {} })
    await expect(backend.read('k')).resolves.toEqual({ status: 'missing' })

    get.mockResolvedValueOnce({ data: { k: null } })
    await expect(backend.read('k')).resolves.toEqual({ status: 'missing' })
  })

  test('returns error on 500, network failure, or non-object payload', async () => {
    get.mockResolvedValueOnce({ data: 'pong' })
    await backend.ping()

    get.mockRejectedValueOnce({ response: { status: 500 } })
    await expect(backend.read('k')).resolves.toEqual({ status: 'error' })

    get.mockRejectedValueOnce(new Error('Network Error'))
    await expect(backend.read('k')).resolves.toEqual({ status: 'error' })

    get.mockResolvedValueOnce({ data: '<!DOCTYPE html>' })
    await expect(backend.read('k')).resolves.toEqual({ status: 'error' })
  })
})
