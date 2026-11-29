import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref, watch } from 'vue'
import SearchFilterBar from './SearchFilterBar.vue'
import vuetify from '@/plugins/vuetify'
import type { SearchFilters, SearchResult } from '@/types/vuetorrent'

vi.mock('@/composables', () => ({
  useI18nUtils: () => ({ t: (key: string) => key }),
  useNumberFormatter: () => ({ formatData: ({ data }: { data: number }) => String(data) }),
}))

vi.mock('@/stores', () => ({
  useVueTorrentStore: () => ({ useBinarySize: ref(false) }),
}))

const RangeSlider = defineComponent({
  name: 'VRangeSlider',
  props: { modelValue: Array },
  emits: ['update:modelValue'],
  template: '<div />',
})

const results = [
  { nbSeeders: 0, fileSize: 0 },
  { nbSeeders: 100, fileSize: 1000 },
] as SearchResult[]

const global = { plugins: [vuetify], stubs: { VRangeSlider: RangeSlider, SearchRangeFilterDialog: true } }

function createFilters() {
  return reactive<SearchFilters>({
    title: '',
    category: 'all',
    plugin: 'enabled',
    seedsMin: 0,
    seedsMax: 100,
    isSeedsModified: false,
    sizeMin: 0,
    sizeMax: 1000,
    // isSizeModified: false,
  })
}

describe('SearchFilterBar.vue', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('updates the filters once the slider has settled, while the slider stays responsive', async () => {
    const filters = createFilters()
    const onSeedsMinChange = vi.fn()
    watch(() => filters.seedsMin, onSeedsMinChange, { flush: 'sync' })
    const wrapper = mount(SearchFilterBar, { props: { filters, results }, global })
    const [seeds, size] = wrapper.findAllComponents(RangeSlider)

    seeds.vm.$emit('update:modelValue', [10, 100])
    vi.advanceTimersByTime(200)
    seeds.vm.$emit('update:modelValue', [20, 100])
    size.vm.$emit('update:modelValue', [100, 1000])
    await nextTick()

    expect(seeds.props('modelValue')).toEqual([20, 100])
    expect(size.props('modelValue')).toEqual([100, 1000])
    expect(filters.isSeedsModified).toBe(true)
    expect(filters.seedsMin).toBe(0)
    expect(filters.sizeMin).toBe(0)

    vi.advanceTimersByTime(250)
    expect(filters.seedsMin).toBe(20)
    expect(filters.sizeMin).toBe(100)
    expect(onSeedsMinChange).toHaveBeenCalledTimes(1)
  })

  it('follows filters changed elsewhere without being overwritten by a pending value', async () => {
    const filters = createFilters()
    const wrapper = mount(SearchFilterBar, { props: { filters, results }, global })
    const seeds = wrapper.findComponent(RangeSlider)

    seeds.vm.$emit('update:modelValue', [30, 100])
    filters.seedsMin = 40
    filters.seedsMax = 80
    await nextTick()
    expect(seeds.props('modelValue')).toEqual([40, 80])

    vi.runAllTimers()
    expect([filters.seedsMin, filters.seedsMax]).toEqual([40, 80])
  })

  it('applies a pending value to the tab it was made on after switching tabs', async () => {
    const tabs = [createFilters(), createFilters()]
    const selected = ref(0)
    const wrapper = mount({ setup: () => () => h(SearchFilterBar, { key: selected.value, filters: tabs[selected.value], results }) }, { global })

    wrapper.findComponent(RangeSlider).vm.$emit('update:modelValue', [15, 100])
    selected.value = 1
    await nextTick()
    vi.runAllTimers()

    expect(tabs[0].seedsMin).toBe(15)
    expect(tabs[1].seedsMin).toBe(0)
  })
})
