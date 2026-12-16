<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18nUtils } from '@/composables'
import { useTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const { textFilter, isQueryRegexMatch } = storeToRefs(useTorrentStore())

const searchIcon = computed(() => (isQueryRegexMatch.value ? 'mdi-regex' : 'mdi-magnify'))

function resetInput() {
  textFilter.value = ''
}

const setTextFilter = useDebounceFn((newValue: string | null) => {
  textFilter.value = newValue ?? ''
}, 300)

const torrentTitleFilter = computed({
  get: () => textFilter.value,
  set: (newValue: string | null) => void setTextFilter(newValue),
})
</script>

<template>
  <v-text-field
    id="searchInput"
    v-model="torrentTitleFilter"
    :label="t('common.search')"
    clearable
    density="compact"
    single-line
    hide-details
    :prepend-inner-icon="searchIcon"
    variant="solo"
    base-color="white"
    @click:clear="resetInput()" />
</template>

<style scoped>
/*
 * Safari workaround: explicitly set min-width: 0 on v-text-field
 * to allow the input to shrink correctly inside flex containers
 * such as v-app-bar. Flex and grid items can have a content-based
 * automatic minimum width; min-width: 0 overrides that minimum.
 *
 * References:
 * https://bugs.webkit.org/show_bug.cgi?id=150024
 * https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/min-width
 */
.v-text-field {
  min-width: 0;
}
</style>
