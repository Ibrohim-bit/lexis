/**
 * src/data/cefrPacks.js
 *
 * Automatically loads all modular community pack JSON files from src/data/packs/
 * via Vite's eager glob import and builds the unified CEFR word bank.
 */

import { buildWordBankFromPacks, normalizeAndSortPacks } from './packUtils'

const packModules = import.meta.glob('./packs/*.json', { eager: true })

const rawPacks = Object.values(packModules).map(mod => mod?.default || mod)

export const OFFLINE_MOCK_PACKS = normalizeAndSortPacks(rawPacks)
export const CEFR_WORD_BANK = buildWordBankFromPacks(OFFLINE_MOCK_PACKS)
