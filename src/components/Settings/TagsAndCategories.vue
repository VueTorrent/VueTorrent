<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, watch } from 'vue'
import { useDisplay } from 'vuetify'
import TreeView from '@/components/Core/TreeView'
import { useI18nUtils, useSafeArea } from '@/composables'
import { useCategoryStore, useDialogStore, useMaindataStore, useTagStore } from '@/stores'
import { Category } from '@/types/qbit/models'

const { t } = useI18nUtils()
const categoryStore = useCategoryStore()
const dialogStore = useDialogStore()
const maindataStore = useMaindataStore()
const tagStore = useTagStore()

const { height: deviceHeight } = useDisplay()
const { appBarHeight } = useSafeArea()
// Same offsets as the torrent content tab: 48px for the tabs and page title, the app bar, and 12px of padding (top and bottom).
const height = computed(() => deviceHeight.value - 48 * 2 - appBarHeight.value - 12 * 2)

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

const expandedCategories = shallowRef(new Set<string>())
const seenParents = new Set<string>()
// Parents start expanded, and new ones (e.g. the first subcategory just created) are expanded when they appear.
watch(
  () => categoryStore.categoryNodes,
  nodes => {
    const added = nodes.filter(node => node.children.length > 0 && !seenParents.has(node.name)).map(node => node.name)
    if (added.length === 0) return

    added.forEach(name => seenParents.add(name))
    expandedCategories.value = new Set([...expandedCategories.value, ...added])
  },
  { immediate: true }
)

const selectedCategories = shallowRef<ReadonlySet<string>>(new Set())

function selectCategory(key: string) {
  selectedCategories.value = new Set([key])
}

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
  <div class="tags-and-categories" :style="{ height: `${height}px` }">
    <v-row class="ma-0">
      <!-- Tags -->
      <v-col cols="12" md="6" class="d-flex flex-column">
        <v-list-subheader class="ml-2">
          {{ t('settings.tagsAndCategories.tagsSubheader') }}
        </v-list-subheader>

        <div v-if="tagStore.tags.length > 0" class="pa-2">
          <div v-for="(tag, index) in tagStore.tags" :key="tag" :class="['d-flex align-center py-1 pl-6 pr-2', { divided: index < tagStore.tags.length - 1 }]">
            <div class="flex-grow-1 text-truncate" style="min-width: 0" :title="tag">{{ tag }} ({{ tagStore.torrentsByTag[tag] ?? 0 }})</div>
            <div class="d-flex">
              <v-btn icon="mdi-pencil" variant="plain" :aria-label="t('common.edit')" @click="openTagFormDialog(tag)" />
              <v-btn icon="mdi-delete" color="red" variant="plain" :aria-label="t('common.delete')" @click="deleteTag(tag)" />
            </div>
          </div>
        </div>

        <v-card v-if="tagStore.tags.length === 0">
          <v-card-text>{{ t('settings.tagsAndCategories.noTags') }}</v-card-text>
        </v-card>

        <div class="d-flex flex-wrap ga-2 list-actions">
          <v-btn class="flex-grow-1" color="accent" prepend-icon="mdi-plus" @click="openTagFormDialog()">
            {{ t('settings.tagsAndCategories.createNewTag') }}
          </v-btn>
          <v-btn class="flex-grow-1" color="error" prepend-icon="mdi-delete" :disabled="tagStore.unusedTags.length === 0" @click="deleteUnusedTags()">
            {{ t('settings.tagsAndCategories.deleteUnusedTags') }}
          </v-btn>
        </div>
      </v-col>

      <!-- Categories -->
      <v-col cols="12" md="6" class="d-flex flex-column">
        <v-list-subheader class="ml-2">
          {{ t('settings.tagsAndCategories.categoriesSubheader') }}
        </v-list-subheader>

        <TreeView
          v-if="categoryStore.categories.length > 0"
          v-model:expanded="expandedCategories"
          :roots="categoryStore.categoryTree"
          :get-key="category => category.name"
          :get-children="category => category.children"
          :item-height="56"
          :max-height="Infinity"
          :selection="selectedCategories"
          divided
          @select="(_, category) => selectCategory(category.name)"
          @navigate="selectCategory">
          <template #row="{ node: category }">
            <div class="d-flex align-center py-1 pr-2">
              <div class="flex-grow-1 text-truncate" style="min-width: 0" :title="category.name">{{ category.shortName }} ({{ category.count }})</div>
              <div class="d-flex">
                <v-btn
                  v-if="categoryStore.subcategoriesEnabled"
                  icon="mdi-plus"
                  variant="plain"
                  :aria-label="t('settings.tagsAndCategories.createSubcategory')"
                  @click.stop="openCategoryFormDialog(undefined, category.name + '/')" />
                <v-btn icon="mdi-pencil" variant="plain" :aria-label="t('common.edit')" @click.stop="openCategoryFormDialog(category)" />
                <v-btn icon="mdi-delete" color="red" variant="plain" :aria-label="t('common.delete')" @click.stop="deleteCategory(category)" />
              </div>
            </div>
          </template>
        </TreeView>

        <v-card v-if="categoryStore.categories.length === 0">
          <v-card-text>{{ t('settings.tagsAndCategories.noCategories') }}</v-card-text>
        </v-card>

        <div class="d-flex flex-wrap ga-2 list-actions">
          <v-btn class="flex-grow-1" color="accent" prepend-icon="mdi-plus" @click="openCategoryFormDialog()">
            {{ t('settings.tagsAndCategories.createNewCategory') }}
          </v-btn>
          <v-btn class="flex-grow-1" color="error" prepend-icon="mdi-delete" :disabled="categoryStore.unusedCategories.length === 0" @click="deleteUnusedCategories()">
            {{ t('settings.tagsAndCategories.deleteUnusedCategories') }}
          </v-btn>
        </div>
      </v-col>
    </v-row>
  </div>
</template>

<style scoped lang="scss">
// One scroll container for both lists, so they scroll together and both columns are always as tall as the screen.
.tags-and-categories {
  overflow-y: auto;

  > .v-row {
    min-height: 100%;
  }
}

// A thin line under each tag but the last, drawn inside the row so it does not change its height (the category rows do the same).
.divided {
  background-image: linear-gradient(rgba(var(--v-theme-on-surface), 0.3), rgba(var(--v-theme-on-surface), 0.3));
  background-repeat: no-repeat;
  background-size: 100% 1px;
  background-position: bottom;
}

// Pinned to the bottom of the columns, also while scrolling.
.list-actions {
  position: sticky;
  bottom: 0;
  margin-top: auto;
  padding-top: 8px;
  background: rgb(var(--v-theme-background));
  z-index: 1;
}
</style>
