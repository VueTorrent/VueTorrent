#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Overlay a fresh Tolgee export on the locale files checked into the repository.
 *
 * Every non-English locale is replaced by the export, as before. `en.json` is merged: the
 * export wins for every key it defines, but English keys that only exist in the repository
 * are kept. English is the source language for strings added by feature PRs; without this
 * merge the weekly translation sync and the release build drop those keys until they have
 * been imported into Tolgee (see issue #3089).
 */

export function isMessageObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Merge the English messages of the Tolgee export into the ones currently in the repository.
 * The export wins whenever it defines a key; repository-only keys are retained.
 */
export function mergeEnglishMessages(exported, local) {
  if (!isMessageObject(exported) || !isMessageObject(local)) return exported

  const merged = {}
  for (const [key, localValue] of Object.entries(local)) {
    if (!Object.hasOwn(exported, key)) {
      merged[key] = localValue
      continue
    }
    const exportedValue = exported[key]
    merged[key] = isMessageObject(exportedValue) && isMessageObject(localValue) ? mergeEnglishMessages(exportedValue, localValue) : exportedValue
  }
  for (const [key, exportedValue] of Object.entries(exported)) {
    if (!Object.hasOwn(local, key)) merged[key] = exportedValue
  }
  return merged
}

/** Dot-separated leaf keys present in the repository English file but absent from the export. */
export function keysMissingFromExport(exported, local, prefix = '') {
  const missing = []
  if (!isMessageObject(local)) return missing

  for (const [key, localValue] of Object.entries(local)) {
    const keyPath = prefix ? `${prefix}.${key}` : key
    if (!isMessageObject(exported) || !Object.hasOwn(exported, key)) {
      if (isMessageObject(localValue)) missing.push(...leafKeyPaths(localValue, keyPath))
      else missing.push(keyPath)
      continue
    }
    const exportedValue = exported[key]
    if (isMessageObject(exportedValue) && isMessageObject(localValue)) {
      missing.push(...keysMissingFromExport(exportedValue, localValue, keyPath))
    }
  }
  return missing
}

function leafKeyPaths(messages, prefix = '') {
  if (!isMessageObject(messages)) return [prefix]

  const paths = []
  for (const [key, value] of Object.entries(messages)) {
    const keyPath = prefix ? `${prefix}.${key}` : key
    if (isMessageObject(value)) paths.push(...leafKeyPaths(value, keyPath))
    else paths.push(keyPath)
  }
  return paths
}

/**
 * Merge a directory containing the extracted Tolgee export into the locales directory.
 * Only `en.json` is merged; the other locale files are copied from the export verbatim.
 * Every input is parsed and validated before any file is written, so a missing or malformed
 * export never leaves a partially updated or broken set of locale files behind.
 */
export function mergeTolgeeExport(exportDir, localesDir) {
  const summary = { updatedLocales: [], preservedKeys: [] }
  const exportEntries = fs.readdirSync(exportDir, { withFileTypes: true }).filter(entry => entry.isFile() && path.extname(entry.name) === '.json')

  if (exportEntries.length === 0) {
    throw new Error(`No locale JSON files found in the Tolgee export directory: ${exportDir}`)
  }

  // Read and validate everything first: a failed export must not leave a half-updated locales folder.
  const plannedWrites = []
  for (const entry of exportEntries) {
    const exportedPath = path.join(exportDir, entry.name)
    const localPath = path.join(localesDir, entry.name)
    summary.updatedLocales.push(entry.name)

    let exported
    try {
      exported = JSON.parse(fs.readFileSync(exportedPath, 'utf8'))
    } catch (error) {
      throw new Error(`Cannot read Tolgee export file "${entry.name}": ${error.message}`)
    }
    if (!isMessageObject(exported)) {
      throw new Error(`Unexpected Tolgee export file "${entry.name}": expected a JSON object`)
    }

    if (entry.name !== 'en.json' || !fs.existsSync(localPath)) {
      plannedWrites.push({ targetPath: localPath, contents: fs.readFileSync(exportedPath) })
      continue
    }

    let local
    try {
      local = JSON.parse(fs.readFileSync(localPath, 'utf8'))
    } catch (error) {
      throw new Error(`Cannot read existing locale file "${localPath}": ${error.message}`)
    }
    if (!isMessageObject(local)) {
      throw new Error(`Unexpected existing locale file "${localPath}": expected a JSON object`)
    }

    summary.preservedKeys = keysMissingFromExport(exported, local)
    plannedWrites.push({
      targetPath: localPath,
      contents: `${JSON.stringify(mergeEnglishMessages(exported, local), null, 2)}\n`,
    })
  }

  fs.mkdirSync(localesDir, { recursive: true })
  for (const { targetPath, contents } of plannedWrites) {
    // Write next to the target and rename so an interrupted write cannot truncate a locale file.
    const temporaryPath = `${targetPath}.${process.pid}.tmp`
    fs.writeFileSync(temporaryPath, contents)
    fs.renameSync(temporaryPath, targetPath)
  }

  return summary
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [exportDir, localesDir] = process.argv.slice(2)
  if (!exportDir || !localesDir) {
    console.error('Usage: node scripts/merge-tolgee-export.mjs <tolgee-export-dir> <locales-dir>')
    process.exitCode = 1
  } else {
    const summary = mergeTolgeeExport(path.resolve(exportDir), path.resolve(localesDir))
    console.log(`Merged the Tolgee export into ${summary.updatedLocales.length} locale file(s): ${summary.updatedLocales.join(', ')}`)
    if (summary.preservedKeys.length > 0) {
      console.log(`Kept ${summary.preservedKeys.length} English key(s) that are in the repository but not in the Tolgee export. Import them into Tolgee so they can be translated:`)
      for (const key of summary.preservedKeys) console.log(`  - ${key}`)
    }
  }
}
