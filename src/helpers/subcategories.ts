/**
 * First WebAPI version exposing `use_subcategories`.
 * @since WebAPI >= v2.9.0 (qBittorrent 4.6.0)
 */
export const SUBCATEGORIES_OPTIONAL_WEBAPI_VERSION = '2.9.0'

/**
 * First WebAPI version where subcategories are always enabled and `use_subcategories` no longer exists.
 * @since WebAPI >= v2.15.0 (qBittorrent 5.2.0)
 */
export const SUBCATEGORIES_ALWAYS_WEBAPI_VERSION = '2.15.0'

/**
 * First WebAPI version where a subcategory without a save path of its own gets its parent's path plus its own name.
 * @since WebAPI >= v2.10.4 (qBittorrent 5.0.0)
 */
export const SUBCATEGORY_SAVE_PATH_WEBAPI_VERSION = '2.10.4'

/**
 * First WebAPI version where qBittorrent turns a subcategory name into a folder name with `toValidFileName`, which depends on the platform of the server.
 * The change landed just before WebAPI 2.16.0 was introduced and did not bump it.
 * @since WebAPI >= v2.16.0 (qBittorrent 5.3.0)
 */
export const CATEGORY_FOLDER_NAME_WEBAPI_VERSION = '2.16.0'

export type SubcategoriesMode = 'unsupported' | 'optional' | 'always'

export function resolveSubcategoriesMode(isWebApiVersionAtLeast: (version: string) => boolean): SubcategoriesMode {
  if (isWebApiVersionAtLeast(SUBCATEGORIES_ALWAYS_WEBAPI_VERSION)) return 'always'
  if (isWebApiVersionAtLeast(SUBCATEGORIES_OPTIONAL_WEBAPI_VERSION)) return 'optional'
  return 'unsupported'
}

export function isSubcategoriesEnabled(mode: SubcategoriesMode, useSubcategories?: boolean) {
  if (mode === 'always') return true
  if (mode === 'optional') return useSubcategories === true
  return false
}
