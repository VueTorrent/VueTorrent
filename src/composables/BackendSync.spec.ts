import { createTestingPinia } from '@pinia/testing'
import { defineStore, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { useBackendSync } from './BackendSync'

const backendMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))

vi.mock('@/services/backend', () => ({ backend: backendMock }))

const useTestStore = defineStore('backend-sync-test', () => ({ items: ref<string[]>([]), other: ref(0) }))

const useNullStore = defineStore('backend-sync-null-test', () => ({ color: ref<string | null>(null), local: ref('') }))

const useSetStore = defineStore('backend-sync-set-test', () => ({ favourites: ref<Set<string>>(new Set()) }))

function stored(state: Record<string, unknown>) {
  backendMock.get.mockResolvedValue(JSON.stringify(state))
}

beforeEach(() => {
  vi.clearAllMocks()
  backendMock.set.mockResolvedValue(true)
  setActivePinia(createTestingPinia({ stubActions: false }))
})

describe('composables/BackendSync loadState', () => {
  test('restores the saved state into the store', async () => {
    stored({ items: ['a'], other: 2 })
    const store = useTestStore()

    await useBackendSync(store, 'key').loadState()

    expect(store.items).toEqual(['a'])
    expect(store.other).toBe(2)
  })

  test('only restores the keys the filters allow', async () => {
    stored({ items: ['a'], other: 2 })
    const store = useTestStore()

    await useBackendSync(store, 'key', { whitelist: ['items'] }).loadState()

    expect(store.items).toEqual(['a'])
    expect(store.other).toBe(0)
  })

  test('saves the current state when nothing was saved yet', async () => {
    backendMock.get.mockResolvedValue(undefined)
    const store = useTestStore()
    store.items = ['x']

    await useBackendSync(store, 'key').loadState()

    expect(backendMock.set).toHaveBeenCalledTimes(1)
    expect(backendMock.set.mock.calls[0][0]).toBe('key')
  })

  test('does not save over a record that could not be read', async () => {
    backendMock.get.mockRejectedValue(new Error('server error'))
    const sync = useBackendSync(useTestStore(), 'key')

    await expect(sync.loadState()).rejects.toThrow('server error')
    expect(backendMock.set).not.toHaveBeenCalled()
  })

  test('does not rewrite the saved record when it holds a Set', async () => {
    backendMock.get.mockResolvedValue('{"favourites":{"type":"__special__set","value":["name","size"]}}')
    const store = useSetStore()
    const sync = useBackendSync(store, 'key')

    await sync.loadState()
    expect(store.favourites).toEqual(new Set(['name', 'size']))

    await sync.saveState()
    expect(backendMock.set).not.toHaveBeenCalled()

    store.favourites = new Set(['name'])
    await sync.saveState()
    expect(backendMock.set).toHaveBeenCalledTimes(1)
  })

  test('does not rewrite the saved record when it holds a null value', async () => {
    stored({ color: null })
    const store = useNullStore()
    const sync = useBackendSync(store, 'key', { blacklist: ['local'] })

    await sync.loadState()
    store.local = 'only on this device'
    await sync.saveState()
    expect(backendMock.set).not.toHaveBeenCalled()

    store.color = '#fff'
    await sync.saveState()
    expect(backendMock.set).toHaveBeenCalledTimes(1)
  })
})

describe('composables/BackendSync migrate', () => {
  function upgrade(state: Record<string, any>) {
    return { ...state, items: (state.oldItems ?? state.items ?? []).map((item: string) => item.toUpperCase()) }
  }

  test('converts the saved state before it is restored', async () => {
    stored({ oldItems: ['a', 'b'] })
    const store = useTestStore()

    await useBackendSync(store, 'key', { migrate: upgrade }).loadState()

    expect(store.items).toEqual(['A', 'B'])
  })

  test('gets the state as it was saved', async () => {
    stored({ items: ['a'], other: 3 })
    const migrate = vi.fn((state: Record<string, any>) => state)

    await useBackendSync(useTestStore(), 'key', { migrate }).loadState()

    expect(migrate).toHaveBeenCalledTimes(1)
    expect(migrate).toHaveBeenCalledWith({ items: ['a'], other: 3 })
  })

  test('is applied before the key filters', async () => {
    stored({ oldItems: ['a'], other: 5 })
    const store = useTestStore()

    await useBackendSync(store, 'key', { whitelist: ['items'], migrate: upgrade }).loadState()

    expect(store.items).toEqual(['A'])
    expect(store.other).toBe(0)
  })

  test('restores the state as it is without a migration', async () => {
    stored({ oldItems: ['a'], items: ['kept'] })
    const store = useTestStore()

    await useBackendSync(store, 'key').loadState()

    expect(store.items).toEqual(['kept'])
  })

  test('is not used when nothing was saved', async () => {
    backendMock.get.mockResolvedValue(undefined)
    const migrate = vi.fn((state: Record<string, any>) => state)

    await useBackendSync(useTestStore(), 'key', { migrate }).loadState()

    expect(migrate).not.toHaveBeenCalled()
  })

  test('does not rewrite the saved record just because it was restored', async () => {
    stored({ oldItems: ['a'] })
    const store = useTestStore()
    const sync = useBackendSync(store, 'key', { whitelist: ['items'], migrate: upgrade })

    await sync.loadState()
    await sync.saveState()

    expect(backendMock.set).not.toHaveBeenCalled()
  })

  test('saves the converted state once the user changes something', async () => {
    stored({ oldItems: ['a'] })
    const store = useTestStore()
    const sync = useBackendSync(store, 'key', { whitelist: ['items'], migrate: upgrade })

    await sync.loadState()
    store.items = [...store.items, 'B']
    await sync.saveState()

    expect(backendMock.set).toHaveBeenCalledTimes(1)
    expect(JSON.parse(backendMock.set.mock.calls[0][1])).toEqual({ items: ['A', 'B'] })
  })
})
