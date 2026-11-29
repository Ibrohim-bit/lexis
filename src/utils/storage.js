/**
 * src/utils/storage.js
 *
 * Safe localStorage persistence for theme, language, BYOK API config,
 * local learner profile, active in-progress session (F5 protection), and history.
 */

const KEYS = {
  theme: 'lexis-theme',
  lang: 'lexis-lang-v1',
  llm: 'lexis-llm-v1',
  history: 'lexis-history-v1',
  activeSession: 'lexis-active-v1',
  profile: 'lexis-profile-v1',
  hideKeyBanner: 'lexis_hide_key_banner',
}

const MAX_HISTORY_ITEMS = 50
export const VALID_GOALS = ['IELTS Academic', 'General Fluency', 'Academic Reading']

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadTheme() {
  try {
    return localStorage.getItem(KEYS.theme) || 'dark'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(KEYS.theme, theme)
  } catch {
    // ignore
  }
}

export function loadLangPrefs() {
  const saved = safeReadJson(KEYS.lang, null)
  return {
    uiLang: saved?.uiLang === 'ru' ? 'ru' : 'en',
    targetLang: saved?.targetLang || (saved?.uiLang === 'ru' ? 'ru' : 'en'),
  }
}

export function saveLangPrefs(prefs) {
  safeWriteJson(KEYS.lang, prefs)
}

export function loadLlmConfig() {
  const saved = safeReadJson(KEYS.llm, null)
  return {
    provider: saved?.provider || 'groq',
    apiKey: saved?.apiKey || '',
    model: saved?.model || '',
    baseUrl: saved?.baseUrl || '',
  }
}

export function saveLlmConfig(config) {
  safeWriteJson(KEYS.llm, config)
}

export function loadProfile() {
  const saved = safeReadJson(KEYS.profile, null)
  const goal = VALID_GOALS.includes(saved?.goal) ? saved.goal : VALID_GOALS[0]
  return {
    name: typeof saved?.name === 'string' ? saved.name : '',
    goal,
  }
}

export function saveProfile(profile) {
  safeWriteJson(KEYS.profile, {
    name: String(profile?.name || ''),
    goal: VALID_GOALS.includes(profile?.goal) ? profile.goal : VALID_GOALS[0],
  })
}

export function loadHistory() {
  const list = safeReadJson(KEYS.history, [])
  return Array.isArray(list) ? list : []
}

export function saveHistory(list) {
  safeWriteJson(KEYS.history, list.slice(0, MAX_HISTORY_ITEMS))
}

export function upsertHistorySession(entry) {
  const current = loadHistory()
  const idx = current.findIndex(item => item.id === entry.id)
  const next = idx !== -1
    ? [entry, ...current.filter(item => item.id !== entry.id)]
    : [entry, ...current]
  saveHistory(next)
  return next.slice(0, MAX_HISTORY_ITEMS)
}

export function deleteHistorySession(id) {
  const next = loadHistory().filter(item => item.id !== id)
  saveHistory(next)
  return next
}

export function clearAllHistory() {
  saveHistory([])
  return []
}

export function loadActiveSession() {
  return safeReadJson(KEYS.activeSession, null)
}

export function saveActiveSession(payload) {
  safeWriteJson(KEYS.activeSession, payload)
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(KEYS.activeSession)
  } catch {
    // ignore
  }
}

export function loadHideKeyBanner() {
  try {
    return localStorage.getItem(KEYS.hideKeyBanner) === '1'
  } catch {
    return false
  }
}

export function saveHideKeyBanner(hidden) {
  try {
    if (hidden) {
      localStorage.setItem(KEYS.hideKeyBanner, '1')
    } else {
      localStorage.removeItem(KEYS.hideKeyBanner)
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function resetAllLocalData() {
  try {
    localStorage.removeItem(KEYS.history)
    localStorage.removeItem(KEYS.activeSession)
    localStorage.removeItem(KEYS.profile)
    localStorage.removeItem(KEYS.llm)
    localStorage.removeItem(KEYS.hideKeyBanner)
  } catch {
    // ignore
  }
}
