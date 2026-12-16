/// <reference types="vite/client" />

import { ImportMetaEnv as BaseImportMetaEnv } from 'vite'

interface ImportMetaEnv extends BaseImportMetaEnv {
  readonly VITE_PACKAGE_VERSION: string

  readonly VITE_QBITTORRENT_TARGET: string

  readonly VITE_USE_MOCK_PROVIDER: string
  /** Set by the build: whether the mock provider is part of it and in use. See vite.config.ts */
  readonly VITE_MOCK_PROVIDER: 'true' | 'false'
  readonly VITE_FAKE_TORRENTS_COUNT: number
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
