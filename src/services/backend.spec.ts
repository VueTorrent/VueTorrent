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
