<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useI18nUtils } from '@/composables'
import { useCategoryStore, useDialogStore, useMaindataStore, useTagStore } from '@/stores'
import { Category } from '@/types/qbit/models'
import type { CategoryNode } from '@/types/vuetorrent'

const { t } = useI18nUtils()
const categoryStore = useCategoryStore()
const dialogStore = useDialogStore()
const maindataStore = useMaindataStore()
const tagStore = useTagStore()

function deleteTag(tagName: string) {
  dialogStore.confirmAction({
    title: t('dialogs.confirm.deleteTag'),
    text: tagName,
    yesColor: 'error',
    onConfirm: async () => {
      await tagStore.deleteTags([tagName])
      maindataStore.startMaindataSync()
    },
  })
}

function deleteUnusedTags() {
  dialogStore.confirmListAction({
    title: t('dialogs.confirm.deleteUnusedTags'),
    items: tagStore.unusedTags,
    yesColor: 'error',
    onConfirm: async () => {
      await tagStore.deleteUnusedTags()
    },
  })
}

const categoryRows = computed(() => {
  const rows: { category: CategoryNode; depth: number }[] = []
  function walk(nodes: CategoryNode[], depth: number) {
    for (const category of nodes) {
      rows.push({ category, depth })
      walk(category.children, depth + 1)
    }
  }
  walk(categoryStore.categoryTree, 0)
  return rows
})

function deleteCategory(category: Category) {
  const descendants = categoryStore.getDescendantNames(category.name)

  async function onConfirm() {
    await categoryStore.deleteCategories([category.name])
    maindataStore.startMaindataSync()
  }

  if (descendants.length === 0) {
    dialogStore.confirmAction({ title: t('dialogs.confirm.deleteCategory'), text: category.name, yesColor: 'error', onConfirm })
    return
  }

  dialogStore.confirmListAction({
    title: t(categoryStore.subcategoriesMode === 'always' ? 'dialogs.confirm.deleteCategoryWithSubcategories' : 'dialogs.confirm.deleteCategoryWithSubcategoriesUncategorized'),
    items: [category.name, ...descendants],
    yesColor: 'error',
    onConfirm,
  })
}

function deleteUnusedCategories() {
  dialogStore.confirmListAction({
    title: t('dialogs.confirm.deleteUnusedCategories'),
    items: categoryStore.unusedCategories,
    yesColor: 'error',
    onConfirm: async () => {
      await categoryStore.deleteUnusedCategories()
    },
  })
}

function openTagFormDialog(initialTag?: string) {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/TagFormDialog.vue')),
    { initialTag },
    maindataStore.startMaindataSync
  )
}

function openCategoryFormDialog(initialCategory?: Category, namePrefix?: string) {
  dialogStore.createDialog(
    defineAsyncComponent(() => import('@/components/Dialogs/CategoryFormDialog.vue')),
    { initialCategory, namePrefix },
    maindataStore.startMaindataSync
  )
}
</script>

<template>
  <v-row>
    <!-- Tags -->
    <v-col cols="12" sm="6">
      <v-list-subheader class="ml-2">
        {{ t('settings.tagsAndCategories.tagsSubheader') }}
      </v-list-subheader>

      <v-sheet v-for="tag in tagStore.tags" :key="tag" rounded="xl" class="d-flex align-center gap">
        <div class="pl-4 py-1 wrap-anywhere">{{ tag }} ({{ tagStore.torrentsByTag[tag] ?? 0 }})</div>
        <v-spacer />
        <div class="d-flex">
          <v-btn icon="mdi-pencil" variant="plain" @click="openTagFormDialog(tag)" />
          <v-btn icon="mdi-delete" color="red" variant="plain" @click="deleteTag(tag)" />
        </div>
      </v-sheet>

      <v-card v-if="tagStore.tags.length === 0">
        <v-card-text>{{ t('settings.tagsAndCategories.noTags') }}</v-card-text>
      </v-card>

      <div class="d-flex ga-2">
        <v-btn class="flex-grow-1" color="accent" prepend-icon="mdi-plus" @click="openTagFormDialog()">
          {{ t('settings.tagsAndCategories.createNewTag') }}
        </v-btn>
        <v-btn class="flex-grow-1" color="error" prepend-icon="mdi-delete" :disabled="tagStore.unusedTags.length === 0" @click="deleteUnusedTags()">
          {{ t('settings.tagsAndCategories.deleteUnusedTags') }}
        </v-btn>
      </div>
    </v-col>

    <!-- Categories -->
    <v-col cols="12" sm="6">
      <v-list-subheader class="ml-2">
        {{ t('settings.tagsAndCategories.categoriesSubheader') }}
      </v-list-subheader>

      <v-sheet v-for="{ category, depth } in categoryRows" :key="category.name" rounded="xl" class="d-flex align-center gap">
        <div class="py-1 wrap-anywhere" :style="{ paddingLeft: `${16 + depth * 24}px` }">{{ category.shortName }} ({{ category.count }})</div>
        <v-spacer />
        <div class="d-flex">
          <v-btn
            v-if="categoryStore.subcategoriesEnabled"
            icon="mdi-subdirectory-arrow-right"
            variant="plain"
            :aria-label="t('settings.tagsAndCategories.createSubcategory')"
            @click="openCategoryFormDialog(undefined, category.name + '/')" />
          <v-btn icon="mdi-pencil" variant="plain" @click="openCategoryFormDialog(category)" />
          <v-btn icon="mdi-delete" color="red" variant="plain" @click="deleteCategory(category)" />
        </div>
      </v-sheet>

      <v-card v-if="categoryStore.categories.length === 0">
        <v-card-text>{{ t('settings.tagsAndCategories.noCategories') }}</v-card-text>
      </v-card>

      <div class="d-flex ga-2">
        <v-btn class="flex-grow-1" color="accent" prepend-icon="mdi-plus" @click="openCategoryFormDialog()">
          {{ t('settings.tagsAndCategories.createNewCategory') }}
        </v-btn>
        <v-btn class="flex-grow-1" color="error" prepend-icon="mdi-delete" :disabled="categoryStore.unusedCategories.length === 0" @click="deleteUnusedCategories()">
          {{ t('settings.tagsAndCategories.deleteUnusedCategories') }}
        </v-btn>
      </div>
    </v-col>
  </v-row>
</template>

<style scoped lang="scss">
.gap {
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: unset;
  }
}
</style>
