import type { InjectionKey, MaybeRefOrGetter } from 'vue'
import type { UseFileTreeReturn } from '@/composables'

export interface FileTreeContext {
  tree: UseFileTreeReturn
  showProgress: MaybeRefOrGetter<boolean>
}

export const fileTreeKey: InjectionKey<FileTreeContext> = Symbol('fileTree')
