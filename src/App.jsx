import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import './App.css'
import { fetchServerConfig, getLastFreeRemaining, validateWords, generateLesson } from './api/client'
import { adaptLesson } from './utils/sessionAdapter'
import { decodeLessonFromHash } from './utils/shareUrl'
import { fisherYatesShuffle } from './utils/shuffle'
import {
  isMatch,
  isStep1AnswerMatch,
  parseWordsInput,
  hasInvalidTokens,
  normalizeText,
} from './utils/normalize'
import {
  loadTheme,
  saveTheme,
  loadLangPrefs,
  saveLangPrefs,
  loadLlmConfig,
  saveLlmConfig,
  loadHideKeyBanner,
  saveHideKeyBanner,
  loadProfile,
  saveProfile,
  loadHistory,
  saveHistory,
  upsertHistorySession,
  deleteHistorySession,
  loadActiveSession,
  saveActiveSession,
  clearActiveSession,
  resetAllLocalData,
} from './utils/storage'
import { UI_STRINGS } from './i18n/translations'
import { HeaderBar } from './components/HeaderBar'
import { LandingView } from './components/LandingView'
import { WorkspaceView } from './components/WorkspaceView'
import { Step1Scan } from './components/Step1Scan'
import { Step2Collocations } from './components/Step2Collocations'
import { Step3Recall } from './components/Step3Recall'
import { ResultsView } from './components/ResultsView'
import { NewSessionDrawer } from './components/NewSessionDrawer'
import { ApiKeyDrawer } from './components/ApiKeyDrawer'
import { SessionActionsDrawer } from './components/SessionActionsDrawer'
import { ExitConfirmModal } from './components/ExitConfirmModal'

const STEPS = [
  { id: 'INPUT' },
  { id: 'STEP_1' },
  { id: 'STEP_2' },
  { id: 'STEP_3' },
  { id: 'RESULTS' },
]

function computeStreakDays(historyList, todayKey) {
  if (!historyList || historyList.length === 0) return 0
  const days = new Set(
    historyList
      .map(item => (item?.createdAt ? String(item.createdAt).slice(0, 10) : ''))
      .filter(Boolean)
  )
  if (days.size === 0) return 0

  const [y, m, d] = todayKey.split('-').map(Number)
  const cursor = new Date(Date.UTC(y, m - 1, d))
  const todayStr = cursor.toISOString().slice(0, 10)
  if (!days.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
    if (!days.has(cursor.toISOString().slice(0, 10))) return 0
  }

  let streak = 0
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  return streak
}

function buildInProgressEntry({
  id,
  mode,
  packLabel,
  createdAt,
  lesson,
  adaptedSession,
  step,
  userMatches,
  recallAnswers,
  step1Order,
  recallOrder,
  elapsedSeconds,
}) {
  const targetWords = (adaptedSession?.definitions || []).map(d => d.targetWord).filter(Boolean)
  const totalQuestions = adaptedSession?.recallQuestions?.length || targetWords.length
  const recallScore = (adaptedSession?.recallQuestions || []).reduce((score, q) => {
    return isMatch(recallAnswers?.[q.id] || '', q.acceptableVariants) ? score + 1 : score
  }, 0)

  return {
    id,
    status: 'in_progress',
    step,
    createdAt: createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    mode: mode || 'mock',
    packLabel: packLabel || '',
    topic: adaptedSession?.topic || lesson?.topic || '',
    targetWords,
    lesson,
    userMatches: userMatches || {},
    recallAnswers: recallAnswers || {},
    step1Order: step1Order || [],
    recallOrder: recallOrder || [],
    recallScore,
    totalQuestions,
    elapsedSeconds: elapsedSeconds || 0,
    missedWords: [],
  }
}

function getInitialView() {
  if (typeof window === 'undefined') return 'landing'
  if (window.location.hash.includes('lesson=')) return 'session'
  if (window.location.pathname.startsWith('/app')) return 'workspace'
  if (new URLSearchParams(window.location.search).has('words')) return 'workspace'
  return 'landing'
}

export default function App() {
  const [view, setView] = useState(getInitialView)
  const [routePhase, setRoutePhase] = useState('idle') // 'idle' | 'out' | 'loading' | 'in'
  const [landingSlide, setLandingSlide] = useState(0)
  const [activeWsTab, setActiveWsTab] = useState('sessions')
  const [currentStep, setCurrentStep] = useState('INPUT')
  const [activeTab, setActiveTab] = useState('offline')
  const [selectedPackId, setSelectedPackId] = useState(null)

  const [inputText, setInputText] = useState('')
  const [rawLesson, setRawLesson] = useState(null)
  const [sessionMeta, setSessionMeta] = useState({ id: '', mode: 'mock', packLabel: '' })
  const [userMatches, setUserMatches] = useState({})
  const [recallAnswers, setRecallAnswers] = useState({})
  const [step1Order, setStep1Order] = useState([])
  const [recallOrder, setRecallOrder] = useState([])

  // Preferences, Profile & BYOK Config
  const [theme, setTheme] = useState(loadTheme)
  const [langPrefs, setLangPrefs] = useState(loadLangPrefs)
  const [llmConfig, setLlmConfig] = useState(loadLlmConfig)
  const [isKeyBannerHidden, setIsKeyBannerHidden] = useState(() => (
    Boolean(loadLlmConfig().apiKey?.trim()) && loadHideKeyBanner()
  ))
  const [profile, setProfile] = useState(loadProfile)
  const [serverConfig, setServerConfig] = useState({ serverKeyConfigured: false, providers: [] })
  const [todayDateKey] = useState(() => new Date().toISOString().slice(0, 10))

  // UI Overlays (TopDrawer overlays & active-lesson exit safety modal)
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [isNewSessionOpen, setIsNewSessionOpen] = useState(false)
  const [isApiDrawerOpen, setIsApiDrawerOpen] = useState(false)
  const [selectedSessionItem, setSelectedSessionItem] = useState(null)
  const [isSessionDrawerOpen, setIsSessionDrawerOpen] = useState(false)
  const [isExitModalOpen, setIsExitModalOpen] = useState(false)

  // Step 2 Preposition Drill Mode
  const [hidePrepositions, setHidePrepositions] = useState(false)
  const [revealedPreps, setRevealedPreps] = useState({})

  // Loading & Validation
  const [loadingStage, setLoadingStage] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [validationIssues, setValidationIssues] = useState([])
  const [error, setError] = useState(null)
  const [errorCode, setErrorCode] = useState('')
  const [freeRemaining, setFreeRemaining] = useState(null)

  // Timer & Step 1 state
  const [sessionStartTime, setSessionStartTime] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [passageFontSize, setPassageFontSize] = useState(20)
  const [focusedDefIdx, setFocusedDefIdx] = useState(-1)

  // History & F5 Resume
  const [history, setHistory] = useState(loadHistory)
  const [pendingResume, setPendingResume] = useState(() => {
    const saved = loadActiveSession()
    if (saved && saved.rawLesson && ['STEP_1', 'STEP_2', 'STEP_3'].includes(saved.currentStep)) {
      return saved
    }
    return null
  })

  // DOM & History Sentinel Refs
  const textareaRef = useRef(null)
  const step1InputsRef = useRef([])
  const step1ContinueRef = useRef(null)
  const step2LockRef = useRef(null)
  const step3InputsRef = useRef([])
  const step3FinishRef = useRef(null)
  const restartBtnRef = useRef(null)
  const defItemsRef = useRef([])
  const latestAnswersRef = useRef({ userMatches, recallAnswers })
  const hasHistorySentinelRef = useRef(false)
  const isActiveLessonRef = useRef(false)
  const elapsedRef = useRef(0)
  const viewRef = useRef(view)
  const routeTimersRef = useRef([])

  const isActiveLesson = view === 'session' && ['STEP_1', 'STEP_2', 'STEP_3'].includes(currentStep)

  useEffect(() => {
    latestAnswersRef.current = { userMatches, recallAnswers }
  }, [userMatches, recallAnswers])

  useEffect(() => {
    isActiveLessonRef.current = isActiveLesson
  }, [isActiveLesson])

  useEffect(() => {
    elapsedRef.current = elapsed
  }, [elapsed])

  useEffect(() => {
    viewRef.current = view
  }, [view])

  const clearRouteTimers = useCallback(() => {
    routeTimersRef.current.forEach(clearTimeout)
    routeTimersRef.current = []
  }, [])

  useEffect(() => {
    return () => clearRouteTimers()
  }, [clearRouteTimers])

  const t = UI_STRINGS[langPrefs.uiLang] || UI_STRINGS.en

  // Adapt lesson reactively when rawLesson or targetLang changes
  const session = useMemo(() => {
    if (!rawLesson) return null
    return adaptLesson(rawLesson, langPrefs.targetLang)
  }, [rawLesson, langPrefs.targetLang])

  // Shuffled Step 1 definitions (Fisher-Yates once per session initialization)
  const orderedDefinitions = useMemo(() => {
    if (!session?.definitions?.length) return []
    if (!step1Order || step1Order.length === 0) return session.definitions
    const byId = new Map(session.definitions.map(d => [d.id, d]))
    const ordered = step1Order.map(id => byId.get(id)).filter(Boolean)
    const seen = new Set(ordered.map(d => d.id))
    const rest = session.definitions.filter(d => !seen.has(d.id))
    return [...ordered, ...rest]
  }, [session, step1Order])

  // Shuffled Step 3 recall questions (Fisher-Yates) while keeping Results/Anki chronological
  const orderedRecallQuestions = useMemo(() => {
    if (!session?.recallQuestions?.length) return []
    if (!recallOrder || recallOrder.length === 0) return session.recallQuestions
    const byId = new Map(session.recallQuestions.map(q => [q.id, q]))
    const ordered = recallOrder.map(id => byId.get(id)).filter(Boolean)
    const seen = new Set(ordered.map(q => q.id))
    const rest = session.recallQuestions.filter(q => !seen.has(q.id))
    return [...ordered, ...rest]
  }, [session, recallOrder])

  const enterStep3 = useCallback((questionsSource) => {
    const ids = (questionsSource || []).map(q => q.id)
    setRecallOrder(fisherYatesShuffle(ids))
    setCurrentStep('STEP_3')
  }, [])

  // Aggregate live stats, total practice time & vocabulary glossary from completed history
  const vocabStats = useMemo(() => {
    const wordMap = new Map()
    let retentionSum = 0
    let totalSeconds = 0

    const completedHistory = history.filter(item => item.status !== 'in_progress')
    const chronological = [...completedHistory].reverse()
    for (const item of chronological) {
      const total = item.totalQuestions || item.targetWords?.length || 0
      const score = item.recallScore ?? 0
      const pct = total > 0 ? Math.round((score / total) * 100) : 0
      retentionSum += pct
      totalSeconds += item.elapsedSeconds || 0

      const missedSet = new Set((item.missedWords || []).map(w => normalizeText(w)))
      const adaptedCols = adaptLesson(item.lesson || {}, langPrefs.targetLang).collocations || []

      for (const word of item.targetWords || []) {
        const key = normalizeText(word)
        if (!key) continue
        const existing = wordMap.get(key)
        const wasMissed = missedSet.has(key)
        const matchingCol = adaptedCols.find(c => normalizeText(c.targetWord) === key)

        if (!existing) {
          wordMap.set(key, {
            key,
            word,
            attempts: 1,
            misses: wasMissed ? 1 : 0,
            latestMissed: wasMissed,
            chunk: matchingCol?.chunk || '',
            translation: matchingCol?.translation || '',
            lastTopic: item.topic || '',
            status: wasMissed ? 'review' : 'mastered',
          })
        } else {
          existing.attempts += 1
          if (wasMissed) existing.misses += 1
          existing.latestMissed = wasMissed
          existing.status = wasMissed ? 'review' : 'mastered'
          if (matchingCol?.chunk) existing.chunk = matchingCol.chunk
          if (matchingCol?.translation) existing.translation = matchingCol.translation
          if (item.topic) existing.lastTopic = item.topic
        }
      }
    }

    const vocabList = [...wordMap.values()].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'review' ? -1 : 1
      return b.misses - a.misses || a.word.localeCompare(b.word)
    })

    const masteredCount = vocabList.filter(v => v.status === 'mastered').length
    const weakWords = vocabList.filter(v => v.status === 'review').map(v => v.word)
    const retentionPct = completedHistory.length > 0 ? Math.round(retentionSum / completedHistory.length) : 0
    const streakDays = computeStreakDays(completedHistory, todayDateKey)

    return {
      totalSessions: completedHistory.length,
      masteredCount,
      retentionPct,
      streakDays,
      totalSeconds,
      vocabList,
      weakWords,
    }
  }, [history, langPrefs.targetLang, todayDateKey])

  const hasBrowserKey = Boolean(llmConfig.apiKey?.trim())
  const hasAnyApiKey = hasBrowserKey || serverConfig.serverKeyConfigured

  // Fetch server config once
  useEffect(() => {
    fetchServerConfig()
      .then(cfg => {
        setServerConfig(cfg)
        if (typeof cfg?.remaining === 'number') {
          setFreeRemaining(cfg.remaining)
        }
      })
      .catch(() => {})
  }, [])

  const handleChangeLandingSlide = useCallback((nextIdx) => {
    setLandingSlide(nextIdx)
  }, [])

  // Smooth blur-fade + indigo loading veil transition between / (landing) and /app (workspace)
  const runRouteTransition = useCallback((targetView, { tab, pushUrl, resetSlide = false } = {}) => {
    clearRouteTimers()

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const commitSwitch = () => {
      if (tab) setActiveWsTab(tab)
      if (resetSlide) {
        setLandingSlide(0)
      }
      setView(targetView)
      setCurrentStep('INPUT')
      setIsFocusMode(false)
      setIsNewSessionOpen(false)
      setIsApiDrawerOpen(false)
      setIsSessionDrawerOpen(false)
      if (pushUrl) {
        window.history.pushState({ lexisView: targetView }, '', pushUrl)
      }
    }

    if (prefersReduced) {
      commitSwitch()
      setRoutePhase('idle')
      return
    }

    setRoutePhase('out')
    const t1 = setTimeout(() => {
      commitSwitch()
      setRoutePhase('loading')
      const t2 = setTimeout(() => {
        setRoutePhase('in')
        const t3 = setTimeout(() => {
          setRoutePhase('idle')
        }, 320)
        routeTimersRef.current.push(t3)
      }, 140)
      routeTimersRef.current.push(t2)
    }, 240)
    routeTimersRef.current.push(t1)
  }, [clearRouteTimers])

  // SPA navigation helpers between / (landing) and /app (workspace)
  const navigateToLanding = useCallback(() => {
    if (viewRef.current === 'landing') {
      handleChangeLandingSlide(0)
      return
    }
    if (viewRef.current === 'workspace') {
      runRouteTransition('landing', {
        pushUrl: window.location.pathname !== '/' ? '/' : null,
        resetSlide: true,
      })
      return
    }
    setLandingSlide(0)
    setView('landing')
    setCurrentStep('INPUT')
    setIsNewSessionOpen(false)
    setIsSessionDrawerOpen(false)
    if (window.location.pathname !== '/') {
      window.history.pushState({ lexisView: 'landing' }, '', '/')
    }
  }, [handleChangeLandingSlide, runRouteTransition])

  const navigateToWorkspace = useCallback((tab) => {
    setHistory(loadHistory())
    if (viewRef.current === 'workspace') {
      if (tab) setActiveWsTab(tab)
      return
    }
    if (viewRef.current === 'landing') {
      runRouteTransition('workspace', {
        tab,
        pushUrl: !window.location.pathname.startsWith('/app') ? '/app' : null,
      })
      return
    }
    if (tab) setActiveWsTab(tab)
    setView('workspace')
    setCurrentStep('INPUT')
    if (!window.location.pathname.startsWith('/app')) {
      window.history.pushState({ lexisView: 'workspace' }, '', '/app')
    }
  }, [runRouteTransition])

  // Handle #lesson=<encoded_data> shared links and ?words=w1,w2,w3 query parameters
  useEffect(() => {
    let active = true

    const loadSharedFromHash = async (hash) => {
      if (!hash || !hash.includes('lesson=')) return false
      const prefs = loadLangPrefs()
      const strings = UI_STRINGS[prefs.uiLang] || UI_STRINGS.en
      try {
        const decoded = await decodeLessonFromHash(hash)
        if (!active) return true
        if (!decoded) {
          setError(strings.sharedLoadError)
          setView('workspace')
          window.history.replaceState(null, '', '/app')
          return true
        }
        const adapted = adaptLesson(decoded, prefs.targetLang)
        if (!adapted.text || adapted.definitions.length === 0) {
          setError(strings.sharedLoadError)
          setView('workspace')
          window.history.replaceState(null, '', '/app')
          return true
        }

        window.history.replaceState(null, '', '/app')
        setError(null)
        setValidationIssues([])
        setRawLesson(decoded)
        setSessionMeta({
          id: `shared-${Date.now()}`,
          mode: 'shared',
          packLabel: 'Shared',
          createdAt: new Date().toISOString(),
        })
        setUserMatches({})
        setRecallAnswers({})
        setStep1Order(fisherYatesShuffle(adapted.definitions.map(d => d.id)))
        setRecallOrder([])
        setHidePrepositions(false)
        setRevealedPreps({})
        setSessionStartTime(Date.now())
        setElapsed(0)
        setPassageFontSize(20)
        setFocusedDefIdx(-1)
        setPendingResume(null)
        setIsNewSessionOpen(false)
        setIsSessionDrawerOpen(false)
        setView('session')
        setCurrentStep('STEP_1')
        return true
      } catch {
        if (active) {
          setError(strings.sharedLoadError)
          setView('workspace')
          window.history.replaceState(null, '', '/app')
        }
        return true
      }
    }

    const processInitialUrl = async () => {
      const handledHash = await loadSharedFromHash(window.location.hash)
      if (!active || handledHash) return

      const params = new URLSearchParams(window.location.search)
      const rawWords = params.get('words')
      if (rawWords && rawWords.trim()) {
        const parsed = parseWordsInput(rawWords)
        if (parsed.length > 0) {
          setInputText(parsed.join('\n'))
          setActiveTab('custom')
          setValidationIssues([])
          setError(null)
          setView('workspace')
          setIsNewSessionOpen(true)
          params.delete('words')
          const remaining = params.toString()
          const nextUrl = `/app${remaining ? `?${remaining}` : ''}${window.location.hash}`
          window.history.replaceState(null, '', nextUrl)
          setTimeout(() => {
            textareaRef.current?.focus({ preventScroll: true })
          }, 100)
        }
      }
    }

    processInitialUrl()

    const handleHashChange = () => {
      loadSharedFromHash(window.location.hash)
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => {
      active = false
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [])

  // Sync theme, language prefs, profile
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    saveLangPrefs(langPrefs)
  }, [langPrefs])

  useEffect(() => {
    saveProfile(profile)
  }, [profile])

  // Stopwatch timer
  useEffect(() => {
    if (!sessionStartTime || view !== 'session' || currentStep === 'RESULTS' || currentStep === 'INPUT') {
      return undefined
    }
    const tick = setInterval(() => {
      setElapsed(Math.floor((Date.now() - sessionStartTime) / 1000))
    }, 1000)
    return () => clearInterval(tick)
  }, [sessionStartTime, view, currentStep])

  // Auto-save active session (protects against accidental F5 and syncs in-progress history)
  useEffect(() => {
    if (rawLesson && isActiveLesson) {
      const currentElapsed = elapsedRef.current
      saveActiveSession({
        currentStep,
        rawLesson,
        sessionMeta,
        userMatches,
        recallAnswers,
        step1Order,
        recallOrder,
        elapsed: currentElapsed,
        savedAt: Date.now(),
      })
      if (!sessionMeta.preserveCompleted && session && sessionMeta.id) {
        upsertHistorySession(
          buildInProgressEntry({
            id: sessionMeta.id,
            mode: sessionMeta.mode,
            packLabel: sessionMeta.packLabel,
            createdAt: sessionMeta.createdAt,
            lesson: rawLesson,
            adaptedSession: session,
            step: currentStep,
            userMatches,
            recallAnswers,
            step1Order,
            recallOrder,
            elapsedSeconds: currentElapsed,
          })
        )
      }
    }
  }, [currentStep, isActiveLesson, rawLesson, session, sessionMeta, userMatches, recallAnswers, step1Order, recallOrder])

  // Browser Back button protection during active sessions + SPA popstate sync
  useEffect(() => {
    if (isActiveLesson && !hasHistorySentinelRef.current) {
      window.history.pushState({ lexisSession: true }, '', window.location.href)
      hasHistorySentinelRef.current = true
    } else if (!isActiveLesson) {
      hasHistorySentinelRef.current = false
    }
  }, [isActiveLesson])

  useEffect(() => {
    const handlePopState = () => {
      if (isActiveLessonRef.current) {
        window.history.pushState({ lexisSession: true }, '', window.location.href)
        hasHistorySentinelRef.current = true
        setIsExitModalOpen(true)
        return
      }
      const nextView = window.location.pathname.startsWith('/app') ? 'workspace' : 'landing'
      if (
        nextView !== viewRef.current &&
        (viewRef.current === 'landing' || viewRef.current === 'workspace')
      ) {
        runRouteTransition(nextView, { resetSlide: nextView === 'landing' })
        return
      }
      setView(nextView)
      setCurrentStep('INPUT')
      setIsFocusMode(false)
      setIsNewSessionOpen(false)
      setIsApiDrawerOpen(false)
      setIsSessionDrawerOpen(false)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [runRouteTransition])

  // Derived input & score metrics
  const wordsList = useMemo(() => parseWordsInput(inputText), [inputText])
  const hasInvalidChars = useMemo(() => hasInvalidTokens(inputText), [inputText])

  const step1CorrectCount = useMemo(() => {
    if (!orderedDefinitions.length) return 0
    return orderedDefinitions.reduce((count, def) => {
      const ok = isStep1AnswerMatch(userMatches[def.id] || '', def)
      return ok ? count + 1 : count
    }, 0)
  }, [userMatches, orderedDefinitions])

  const isStep1Complete = Boolean(
    orderedDefinitions.length > 0 && step1CorrectCount === orderedDefinitions.length
  )

  const recallScore = useMemo(() => {
    if (!orderedRecallQuestions.length) return 0
    return orderedRecallQuestions.reduce((score, q) => {
      const ok = isMatch(recallAnswers[q.id] || '', q.acceptableVariants)
      return ok ? score + 1 : score
    }, 0)
  }, [recallAnswers, orderedRecallQuestions])

  const isStep3Complete = Boolean(
    orderedRecallQuestions.length > 0 && recallScore === orderedRecallQuestions.length
  )

  // Callbacks
  const handleChangeUiLang = useCallback((nextUi) => {
    setLangPrefs(prev => {
      const shouldMirror = prev.targetLang === prev.uiLang
      return {
        uiLang: nextUi,
        targetLang: shouldMirror ? nextUi : prev.targetLang,
      }
    })
  }, [])

  const handleChangeTargetLang = useCallback((nextTarget) => {
    setLangPrefs(prev => ({ ...prev, targetLang: nextTarget }))
  }, [])

  const toggleHidePrepositions = useCallback(() => {
    setHidePrepositions(prev => {
      const next = !prev
      if (!next) setRevealedPreps({})
      return next
    })
  }, [])

  const toggleCardPrep = useCallback((colId) => {
    setRevealedPreps(prev => ({ ...prev, [colId]: !prev[colId] }))
  }, [])

  const navigateStep1 = useCallback((targetIdx) => {
    if (!orderedDefinitions.length) return
    const clamped = Math.max(0, Math.min(targetIdx, orderedDefinitions.length - 1))
    setFocusedDefIdx(clamped)
    defItemsRef.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    setTimeout(() => {
      step1InputsRef.current[clamped]?.focus()
    }, 15)
  }, [orderedDefinitions])

  const resetHistorySentinel = useCallback(() => {
    if (hasHistorySentinelRef.current) {
      window.history.replaceState(null, '', window.location.href)
      hasHistorySentinelRef.current = false
    }
  }, [])

  const finishToResults = useCallback(() => {
    if (!session || !rawLesson) {
      resetHistorySentinel()
      setCurrentStep('RESULTS')
      return
    }
    const missedWords = session.recallQuestions
      .filter(q => !isMatch(recallAnswers[q.id] || '', q.acceptableVariants))
      .map(q => q.correctWord)
      .filter(Boolean)

    const targetWords = session.definitions.map(d => d.targetWord).filter(Boolean)

    const entry = {
      id: sessionMeta.id || `sess-${Date.now()}`,
      status: 'completed',
      step: 'RESULTS',
      createdAt: sessionMeta.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      mode: sessionMeta.mode || 'ai',
      packLabel: sessionMeta.packLabel || '',
      topic: session.topic,
      targetWords,
      lesson: rawLesson,
      recallScore,
      totalQuestions: session.recallQuestions.length,
      elapsedSeconds: elapsed,
      missedWords,
    }

    const updatedHistory = upsertHistorySession(entry)
    setHistory(updatedHistory)
    clearActiveSession()
    setPendingResume(null)
    resetHistorySentinel()
    setCurrentStep('RESULTS')
  }, [session, rawLesson, recallAnswers, sessionMeta, recallScore, elapsed, resetHistorySentinel])

  const handleExitToWorkspace = useCallback(() => {
    resetHistorySentinel()
    setRawLesson(null)
    setSessionMeta({ id: '', mode: 'mock', packLabel: '' })
    setUserMatches({})
    setRecallAnswers({})
    setStep1Order([])
    setRecallOrder([])
    setError(null)
    setValidationIssues([])
    setIsFocusMode(false)
    setIsExitModalOpen(false)
    setHidePrepositions(false)
    setRevealedPreps({})
    setSessionStartTime(null)
    setElapsed(0)
    setPassageFontSize(20)
    setFocusedDefIdx(-1)
    clearActiveSession()
    setPendingResume(null)
    setCurrentStep('INPUT')
    navigateToWorkspace('sessions')
  }, [resetHistorySentinel, navigateToWorkspace])

  const handleRequestExit = useCallback(() => {
    if (isActiveLesson) {
      setIsExitModalOpen(true)
    } else if (view === 'session') {
      handleExitToWorkspace()
    } else {
      navigateToLanding()
    }
  }, [isActiveLesson, view, handleExitToWorkspace, navigateToLanding])

  const handleSaveAndExit = useCallback(() => {
    if (rawLesson && isActiveLesson && session && !sessionMeta.preserveCompleted) {
      const inProgressEntry = buildInProgressEntry({
        id: sessionMeta.id || `sess-${Date.now()}`,
        mode: sessionMeta.mode,
        packLabel: sessionMeta.packLabel,
        createdAt: sessionMeta.createdAt,
        lesson: rawLesson,
        adaptedSession: session,
        step: currentStep,
        userMatches,
        recallAnswers,
        step1Order,
        recallOrder,
        elapsedSeconds: elapsed,
      })
      const updatedHistory = upsertHistorySession(inProgressEntry)
      setHistory(updatedHistory)
    }
    clearActiveSession()
    setPendingResume(null)
    resetHistorySentinel()
    setIsExitModalOpen(false)
    setIsFocusMode(false)
    setRawLesson(null)
    setStep1Order([])
    setRecallOrder([])
    setSessionStartTime(null)
    setCurrentStep('INPUT')
    navigateToWorkspace('sessions')
  }, [
    rawLesson,
    isActiveLesson,
    session,
    currentStep,
    sessionMeta,
    userMatches,
    recallAnswers,
    step1Order,
    recallOrder,
    elapsed,
    resetHistorySentinel,
    navigateToWorkspace,
  ])

  // Autofocus on step change
  useEffect(() => {
    if (view !== 'session') return undefined
    const timer = setTimeout(() => {
      const { userMatches: curMatches, recallAnswers: curRecalls } = latestAnswersRef.current
      if (currentStep === 'STEP_1' && orderedDefinitions.length > 0) {
        const firstUnsolved = orderedDefinitions.findIndex(
          def => !isStep1AnswerMatch(curMatches[def.id] || '', def)
        )
        if (firstUnsolved !== -1) {
          step1InputsRef.current[firstUnsolved]?.focus()
        } else {
          step1ContinueRef.current?.focus()
        }
      } else if (currentStep === 'STEP_2') {
        step2LockRef.current?.focus()
      } else if (currentStep === 'STEP_3' && orderedRecallQuestions.length > 0) {
        const firstUnsolved = orderedRecallQuestions.findIndex(
          q => !isMatch(curRecalls[q.id] || '', q.acceptableVariants)
        )
        if (firstUnsolved !== -1) {
          step3InputsRef.current[firstUnsolved]?.focus()
        } else {
          step3FinishRef.current?.focus()
        }
      } else if (currentStep === 'RESULTS') {
        restartBtnRef.current?.focus()
      }
    }, 60)

    return () => clearTimeout(timer)
  }, [view, currentStep, orderedDefinitions, orderedRecallQuestions])

  // Global Keyboard Shortcuts (Esc priority across topmost overlays + trainer navigation)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (isLoading) return

      if (e.key === 'Escape') {
        if (isExitModalOpen) {
          setIsExitModalOpen(false)
          return
        }
        if (isApiDrawerOpen) {
          setIsApiDrawerOpen(false)
          return
        }
        if (isSessionDrawerOpen) {
          setIsSessionDrawerOpen(false)
          return
        }
        if (isNewSessionOpen) {
          setIsNewSessionOpen(false)
          return
        }
      }

      if (isExitModalOpen || isApiDrawerOpen || isNewSessionOpen || isSessionDrawerOpen) return
      if (view !== 'session') return

      const isInsideInput =
        e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT'

      if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') {
        e.preventDefault()
        if (currentStep === 'STEP_1' && orderedDefinitions.length > 0) {
          const currIdx = focusedDefIdx >= 0 ? focusedDefIdx : 0
          if (currIdx < orderedDefinitions.length - 1) {
            navigateStep1(currIdx + 1)
          } else if (isStep1Complete) {
            setCurrentStep('STEP_2')
          } else {
            navigateStep1(0)
          }
        } else if (currentStep === 'STEP_2') {
          enterStep3(session?.recallQuestions)
        } else if (currentStep === 'STEP_3' && orderedRecallQuestions.length > 0) {
          const activeIdx = step3InputsRef.current.findIndex(el => el === document.activeElement)
          const nextIdx = activeIdx >= 0 ? activeIdx + 1 : 0
          if (nextIdx < orderedRecallQuestions.length) {
            step3InputsRef.current[nextIdx]?.focus()
          } else if (isStep3Complete) {
            finishToResults()
          }
        }
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') {
        e.preventDefault()
        if (currentStep === 'STEP_1' && orderedDefinitions.length > 0) {
          const currIdx = focusedDefIdx >= 0 ? focusedDefIdx : 0
          if (currIdx > 0) navigateStep1(currIdx - 1)
          else navigateStep1(orderedDefinitions.length - 1)
        } else if (currentStep === 'STEP_2') {
          setCurrentStep('STEP_1')
        } else if (currentStep === 'STEP_3' && orderedRecallQuestions.length > 0) {
          const activeIdx = step3InputsRef.current.findIndex(el => el === document.activeElement)
          const prevIdx = activeIdx > 0 ? activeIdx - 1 : orderedRecallQuestions.length - 1
          step3InputsRef.current[prevIdx]?.focus()
        }
        return
      }

      if (e.key === ' ' && currentStep === 'STEP_2' && !isInsideInput) {
        e.preventDefault()
        toggleHidePrepositions()
        return
      }

      if ((e.key === 'f' || e.key === 'F') && !isInsideInput && currentStep !== 'INPUT') {
        e.preventDefault()
        setIsFocusMode(prev => !prev)
        return
      }

      if (e.key === 'Escape' && isFocusMode && !isInsideInput) {
        e.preventDefault()
        setIsFocusMode(false)
        return
      }

      if (e.key === 'Enter' && !isInsideInput) {
        if (currentStep === 'STEP_1' && isStep1Complete) {
          e.preventDefault()
          setCurrentStep('STEP_2')
        } else if (currentStep === 'STEP_2') {
          e.preventDefault()
          enterStep3(session?.recallQuestions)
        } else if (currentStep === 'STEP_3' && isStep3Complete) {
          e.preventDefault()
          finishToResults()
        } else if (currentStep === 'RESULTS') {
          e.preventDefault()
          handleExitToWorkspace()
        }
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [
    view,
    currentStep,
    isStep1Complete,
    isStep3Complete,
    isLoading,
    isFocusMode,
    isExitModalOpen,
    isApiDrawerOpen,
    isNewSessionOpen,
    isSessionDrawerOpen,
    session,
    orderedDefinitions,
    orderedRecallQuestions,
    focusedDefIdx,
    enterStep3,
    navigateStep1,
    toggleHidePrepositions,
    finishToResults,
    handleExitToWorkspace,
  ])

  // Step 1 input change + auto-jump (operates on shuffled orderedDefinitions)
  const handleDefMatchChange = (defId, value, index) => {
    setUserMatches(prev => {
      const updated = { ...prev, [defId]: value }
      const targetDef = orderedDefinitions[index]

      if (targetDef && isStep1AnswerMatch(value, targetDef)) {
        setTimeout(() => {
          const forwardIdx = orderedDefinitions.findIndex(
            (d, i) => i > index && !isStep1AnswerMatch(updated[d.id] || '', d)
          )
          const nextIdx = forwardIdx !== -1
            ? forwardIdx
            : orderedDefinitions.findIndex(
                d => !isStep1AnswerMatch(updated[d.id] || '', d)
              )

          if (nextIdx !== -1) navigateStep1(nextIdx)
          else step1ContinueRef.current?.focus()
        }, 10)
      }

      return updated
    })
  }

  const handleStep1KeyDown = (e, index, defId) => {
    const isCtrlRight = (e.ctrlKey || e.metaKey) && e.key === 'ArrowRight'
    const isCtrlLeft = (e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft'
    const totalDefs = orderedDefinitions.length

    if (e.key === 'ArrowDown' || isCtrlRight) {
      e.preventDefault()
      e.stopPropagation()
      if (index < totalDefs - 1) navigateStep1(index + 1)
      else if (isStep1Complete) step1ContinueRef.current?.focus()
      else navigateStep1(0)
    } else if (e.key === 'ArrowUp' || isCtrlLeft) {
      e.preventDefault()
      e.stopPropagation()
      if (index > 0) navigateStep1(index - 1)
      else navigateStep1(totalDefs - 1)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      const def = orderedDefinitions[index]
      const isAlreadyCorrect = isStep1AnswerMatch(userMatches[defId] || '', def)
      if (!isAlreadyCorrect) {
        setUserMatches(prev => ({ ...prev, [defId]: '' }))
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (isStep1Complete) {
        setCurrentStep('STEP_2')
      } else {
        const nextUnsolved = orderedDefinitions.findIndex(
          (d, i) => i > index && !isStep1AnswerMatch(userMatches[d.id] || '', d)
        )
        if (nextUnsolved !== -1) {
          navigateStep1(nextUnsolved)
        } else {
          const anyUnsolved = orderedDefinitions.findIndex(
            d => !isStep1AnswerMatch(userMatches[d.id] || '', d)
          )
          if (anyUnsolved !== -1) navigateStep1(anyUnsolved)
          else step1ContinueRef.current?.focus()
        }
      }
    }
  }

  // Step 3 recall change + auto-jump (operates on shuffled orderedRecallQuestions)
  const handleRecallChange = (qId, value, index) => {
    setRecallAnswers(prev => {
      const updated = { ...prev, [qId]: value }
      const targetQuestion = orderedRecallQuestions[index]

      if (targetQuestion && isMatch(value, targetQuestion.acceptableVariants)) {
        setTimeout(() => {
          const forwardIdx = orderedRecallQuestions.findIndex(
            (q, i) => i > index && !isMatch(updated[q.id] || '', q.acceptableVariants)
          )
          const nextIdx = forwardIdx !== -1
            ? forwardIdx
            : orderedRecallQuestions.findIndex(
                q => !isMatch(updated[q.id] || '', q.acceptableVariants)
              )

          if (nextIdx !== -1) step3InputsRef.current[nextIdx]?.focus()
          else step3FinishRef.current?.focus()
        }, 10)
      }

      return updated
    })
  }

  const handleStep3KeyDown = (e, index, qId) => {
    const isCtrlRight = (e.ctrlKey || e.metaKey) && e.key === 'ArrowRight'
    const isCtrlLeft = (e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft'
    const totalCount = orderedRecallQuestions.length

    if (e.key === 'ArrowDown' || isCtrlRight) {
      e.preventDefault()
      e.stopPropagation()
      if (index + 1 < totalCount) step3InputsRef.current[index + 1]?.focus()
      else if (isStep3Complete) step3FinishRef.current?.focus()
      else step3InputsRef.current[0]?.focus()
    } else if (e.key === 'ArrowUp' || isCtrlLeft) {
      e.preventDefault()
      e.stopPropagation()
      if (index > 0) step3InputsRef.current[index - 1]?.focus()
      else step3InputsRef.current[totalCount - 1]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setRecallAnswers(prev => ({ ...prev, [qId]: '' }))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (isStep3Complete) {
        finishToResults()
      } else if (index + 1 < totalCount) {
        step3InputsRef.current[index + 1]?.focus()
      } else {
        step3FinishRef.current?.focus()
      }
    }
  }

  // Launch Offline Mock Pack
  const handleStartOfflinePack = (pack) => {
    const adapted = adaptLesson(pack.lesson, langPrefs.targetLang)
    const initialStep1Order = fisherYatesShuffle(adapted.definitions.map(d => d.id))
    setError(null)
    setValidationIssues([])
    setRawLesson(pack.lesson)
    setSessionMeta({
      id: `sess-${Date.now()}`,
      mode: 'mock',
      packLabel: pack.badge,
      createdAt: new Date().toISOString(),
    })
    setUserMatches({})
    setRecallAnswers({})
    setStep1Order(initialStep1Order)
    setRecallOrder([])
    setHidePrepositions(false)
    setRevealedPreps({})
    setSessionStartTime(Date.now())
    setElapsed(0)
    setPassageFontSize(20)
    setFocusedDefIdx(-1)
    setPendingResume(null)
    setIsNewSessionOpen(false)
    setSelectedPackId(null)
    setIsSessionDrawerOpen(false)
    if (!window.location.pathname.startsWith('/app')) {
      window.history.pushState({ lexisView: 'workspace' }, '', '/app')
    }
    setView('session')
    setCurrentStep('STEP_1')
  }

  // Launch Custom AI Lesson (Hybrid: direct browser BYOK or Built-in Free AI via /api/generate)
  const handleStartCustom = async () => {
    if (wordsList.length === 0 || wordsList.length > 25 || hasInvalidChars) return

    setError(null)
    setErrorCode('')
    setValidationIssues([])
    setIsLoading(true)
    setLoadingStage(0)

    const stageTimer = setInterval(() => {
      setLoadingStage(s => Math.min(s + 1, t.loadingStages.length - 1))
    }, 2400)

    try {
      const validation = await validateWords(wordsList, {
        uiLang: langPrefs.uiLang,
        llmConfig,
      })
      if (!validation.ok && validation.issues?.length > 0) {
        setValidationIssues(validation.issues)
        return
      }

      const raw = await generateLesson(wordsList, {
        targetLang: langPrefs.targetLang,
        llmConfig,
      })

      const latestQuota = getLastFreeRemaining()
      if (typeof latestQuota === 'number') {
        setFreeRemaining(latestQuota)
      }

      const adapted = adaptLesson(raw, langPrefs.targetLang)
      const initialStep1Order = fisherYatesShuffle(adapted.definitions.map(d => d.id))

      setRawLesson(raw)
      setSessionMeta({
        id: `sess-${Date.now()}`,
        mode: 'ai',
        packLabel: 'AI',
        createdAt: new Date().toISOString(),
      })
      setUserMatches({})
      setRecallAnswers({})
      setStep1Order(initialStep1Order)
      setRecallOrder([])
      setHidePrepositions(false)
      setRevealedPreps({})
      setSessionStartTime(Date.now())
      setElapsed(0)
      setPassageFontSize(20)
      setFocusedDefIdx(-1)
      setPendingResume(null)
      setIsNewSessionOpen(false)
      setIsSessionDrawerOpen(false)
      if (!window.location.pathname.startsWith('/app')) {
        window.history.pushState({ lexisView: 'workspace' }, '', '/app')
      }
      setView('session')
      setCurrentStep('STEP_1')
    } catch (err) {
      const latestQuota = getLastFreeRemaining()
      if (typeof latestQuota === 'number') {
        setFreeRemaining(latestQuota)
      }
      const code = err.code || ''
      setErrorCode(code)
      if (code === 'FREE_QUOTA_EXCEEDED' || err.status === 429) {
        setError(t.aiQuotaExceededHint)
      } else if (code === 'NO_SERVER_KEY' || err.status === 503) {
        setError(t.aiNoServerKeyHint)
      } else {
        setError(err.message || 'Server connection error')
      }
      if (code === 'API_KEY_REQUIRED' || err.status === 401) {
        setIsApiDrawerOpen(true)
      }
    } finally {
      clearInterval(stageTimer)
      setIsLoading(false)
    }
  }

  const handleRemoveInvalidWords = () => {
    const invalidSet = new Set(validationIssues.map(i => normalizeText(i.word)))
    const filtered = wordsList.filter(w => !invalidSet.has(normalizeText(w)))
    setInputText(filtered.join('\n'))
    setValidationIssues([])
  }

  // Resume interrupted session
  const handleResumeSession = () => {
    if (!pendingResume) return
    const adapted = adaptLesson(pendingResume.rawLesson, langPrefs.targetLang)
    const savedStep1Order = Array.isArray(pendingResume.step1Order) && pendingResume.step1Order.length > 0
      ? pendingResume.step1Order
      : fisherYatesShuffle(adapted.definitions.map(d => d.id))
    const savedOrder = Array.isArray(pendingResume.recallOrder) && pendingResume.recallOrder.length > 0
      ? pendingResume.recallOrder
      : (pendingResume.currentStep === 'STEP_3'
        ? fisherYatesShuffle(adapted.recallQuestions.map(q => q.id))
        : [])

    setRawLesson(pendingResume.rawLesson)
    setSessionMeta(pendingResume.sessionMeta || { id: `sess-${Date.now()}`, mode: 'mock', packLabel: '' })
    setUserMatches(pendingResume.userMatches || {})
    setRecallAnswers(pendingResume.recallAnswers || {})
    setStep1Order(savedStep1Order)
    setRecallOrder(savedOrder)
    const restoredElapsed = pendingResume.elapsed || 0
    setElapsed(restoredElapsed)
    setSessionStartTime(Date.now() - restoredElapsed * 1000)
    setView('session')
    setCurrentStep(pendingResume.currentStep || 'STEP_1')
    setPendingResume(null)
  }

  const handleDismissResume = () => {
    clearActiveSession()
    setPendingResume(null)
  }

  // Resume an unfinished session directly from Workspace Sessions list
  const handleResumeHistorySession = useCallback((item) => {
    if (!item?.lesson) return
    const adapted = adaptLesson(item.lesson, langPrefs.targetLang)
    const targetStep = ['STEP_1', 'STEP_2', 'STEP_3'].includes(item.step) ? item.step : 'STEP_1'
    const restoredStep1Order = Array.isArray(item.step1Order) && item.step1Order.length > 0
      ? item.step1Order
      : fisherYatesShuffle(adapted.definitions.map(d => d.id))
    const restoredRecallOrder = Array.isArray(item.recallOrder) && item.recallOrder.length > 0
      ? item.recallOrder
      : (targetStep === 'STEP_3'
        ? fisherYatesShuffle(adapted.recallQuestions.map(q => q.id))
        : [])
    const restoredElapsed = item.elapsedSeconds || 0

    setError(null)
    setValidationIssues([])
    setRawLesson(item.lesson)
    setSessionMeta({
      id: item.id,
      mode: item.mode || 'mock',
      packLabel: item.packLabel || '',
      createdAt: item.createdAt,
    })
    setUserMatches(item.userMatches || {})
    setRecallAnswers(item.recallAnswers || {})
    setStep1Order(restoredStep1Order)
    setRecallOrder(restoredRecallOrder)
    setHidePrepositions(false)
    setRevealedPreps({})
    setElapsed(restoredElapsed)
    setSessionStartTime(Date.now() - restoredElapsed * 1000)
    setPassageFontSize(20)
    setFocusedDefIdx(-1)
    setPendingResume(null)
    setIsNewSessionOpen(false)
    setIsSessionDrawerOpen(false)
    if (!window.location.pathname.startsWith('/app')) {
      window.history.pushState({ lexisView: 'workspace' }, '', '/app')
    }
    setView('session')
    setCurrentStep(targetStep)
  }, [langPrefs.targetLang])

  const handleDeleteHistorySession = useCallback((id) => {
    const next = deleteHistorySession(id)
    setHistory(next)
    setPendingResume(prev => {
      if (prev?.sessionMeta?.id === id) {
        clearActiveSession()
        return null
      }
      return prev
    })
    setSelectedSessionItem(prev => (prev?.id === id ? null : prev))
  }, [])

  // History Session Actions
  const handleReviewFromHistory = (item) => {
    setRawLesson(item.lesson)
    setSessionMeta({
      id: item.id,
      mode: item.mode,
      packLabel: item.packLabel || '',
      createdAt: item.createdAt,
      preserveCompleted: item.status !== 'in_progress',
    })
    const adapted = adaptLesson(item.lesson, langPrefs.targetLang)
    const prefilledMatches = {}
    adapted.definitions.forEach(def => {
      prefilledMatches[def.id] = def.targetWord
    })
    setUserMatches(prefilledMatches)
    setRecallAnswers({})
    setStep1Order(fisherYatesShuffle(adapted.definitions.map(d => d.id)))
    setRecallOrder([])
    setHidePrepositions(false)
    setRevealedPreps({})
    setSessionStartTime(Date.now())
    setElapsed(0)
    setView('session')
    setCurrentStep('STEP_2')
  }

  const handleRetryRecallFromHistory = (item) => {
    const adapted = adaptLesson(item.lesson, langPrefs.targetLang)
    setRawLesson(item.lesson)
    setSessionMeta({
      id: item.id,
      mode: item.mode,
      packLabel: item.packLabel || '',
      createdAt: item.createdAt,
      preserveCompleted: item.status !== 'in_progress',
    })
    setUserMatches({})
    setRecallAnswers({})
    setStep1Order(fisherYatesShuffle(adapted.definitions.map(d => d.id)))
    setSessionStartTime(Date.now())
    setElapsed(0)
    setView('session')
    enterStep3(adapted.recallQuestions)
  }

  const handlePracticeWords = (words) => {
    resetHistorySentinel()
    const uniqueWords = [...new Set((words || []).filter(Boolean))].slice(0, 25)
    setInputText(uniqueWords.join('\n'))
    setActiveTab('custom')
    setValidationIssues([])
    setError(null)
    setIsFocusMode(false)
    setRawLesson(null)
    setStep1Order([])
    setRecallOrder([])
    setSessionStartTime(null)
    setCurrentStep('INPUT')
    setIsSessionDrawerOpen(false)
    navigateToWorkspace()
    setIsNewSessionOpen(true)
    setTimeout(() => {
      textareaRef.current?.focus({ preventScroll: true })
    }, 80)
  }

  const handleSaveApiConfig = (cfg) => {
    setLlmConfig(cfg)
    saveLlmConfig(cfg)
    if (!cfg?.apiKey?.trim()) {
      saveHideKeyBanner(false)
      setIsKeyBannerHidden(false)
    }
    setError(null)
    setErrorCode('')
  }

  const handleDismissKeyBanner = () => {
    saveHideKeyBanner(true)
    setIsKeyBannerHidden(true)
  }

  const handleImportBackup = ({ history: importedHistory, profile: importedProfile, langPrefs: importedLangPrefs }) => {
    if (Array.isArray(importedHistory)) {
      const existingIds = new Set(importedHistory.map(i => i.id))
      const merged = [...importedHistory, ...history.filter(h => !existingIds.has(h.id))]
      saveHistory(merged)
      setHistory(merged)
    }
    if (importedProfile && typeof importedProfile === 'object') {
      setProfile(prev => ({ ...prev, ...importedProfile }))
    }
    if (importedLangPrefs && typeof importedLangPrefs === 'object') {
      setLangPrefs(prev => ({
        uiLang: importedLangPrefs.uiLang === 'ru' ? 'ru' : (importedLangPrefs.uiLang === 'en' ? 'en' : prev.uiLang),
        targetLang: importedLangPrefs.targetLang || prev.targetLang,
      }))
    }
  }

  const handleResetAllData = () => {
    resetAllLocalData()
    setHistory([])
    setPendingResume(null)
    setProfile(loadProfile())
    setLlmConfig({ provider: 'groq', apiKey: '', model: '', baseUrl: '' })
    setIsKeyBannerHidden(false)
    setIsSessionDrawerOpen(false)
    setSelectedSessionItem(null)
  }

  if (isLoading) {
    return (
      <div className="loading-overlay" role="status" aria-live="polite" data-theme={theme}>
        <div className="loading-ring">
          <div className="loading-ring-inner" />
        </div>
        <div className="loading-text-block">
          <p className="loading-stage">{t.loadingStages[loadingStage]}</p>
          <p className="loading-sub">{t.loadingSub}</p>
        </div>
        <div className="loading-progress">
          {t.loadingStages.map((_, i) => (
            <div key={i} className={`loading-tick ${i <= loadingStage ? 'done' : ''}`} />
          ))}
        </div>
      </div>
    )
  }

  const isSession = view === 'session'
  const isLanding = view === 'landing'
  const currentStepIdx = STEPS.findIndex(s => s.id === currentStep)
  const isAnyOverlayOpen = isNewSessionOpen || isApiDrawerOpen || isSessionDrawerOpen || isExitModalOpen

  const routeStageClass =
    routePhase === 'out'
      ? 'route-stage-out'
      : routePhase === 'loading'
        ? 'route-stage-hidden'
        : routePhase === 'in'
          ? 'route-stage-in'
          : ''

  return (
    <div
      className={`app-shell ${isSession ? 'session-locked-viewport' : isLanding ? 'landing-viewport-locked' : 'workspace-shell'} ${isFocusMode ? 'focus-mode-active' : ''}`}
      data-theme={theme}
    >
      {/* Translucent blur + thin #6366F1 loading veil between / and /app */}
      {routePhase !== 'idle' && (
        <div className={`route-transition-veil phase-${routePhase}`} aria-hidden="true">
          <div className="route-veil-loader">
            <div className="route-veil-bar" />
          </div>
        </div>
      )}

      {/* VIEW 1: FULLSCREEN SLIDE-SCROLL LANDING PAGE (/) */}
      {isLanding && (
        <div className={`route-stage landing-route-stage ${routeStageClass}`}>
          <HeaderBar
            t={t}
            view={view}
            currentStep={currentStep}
            isFocusMode={isFocusMode}
            onToggleFocus={() => setIsFocusMode(true)}
            theme={theme}
            onToggleTheme={() => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))}
            uiLang={langPrefs.uiLang}
            onChangeUiLang={handleChangeUiLang}
            sessionStartTime={sessionStartTime}
            elapsed={elapsed}
            session={session}
            step1CorrectCount={step1CorrectCount}
            recallScore={recallScore}
            onOpenWorkspace={navigateToWorkspace}
            onResetLandingSlide={() => handleChangeLandingSlide(0)}
            onRequestExit={handleRequestExit}
          />
          <main className="landing-workspace">
            <LandingView
              t={t}
              uiLang={langPrefs.uiLang}
              targetLang={langPrefs.targetLang}
              activeSlide={landingSlide}
              onChangeSlide={handleChangeLandingSlide}
              onOpenWorkspace={navigateToWorkspace}
              onStartOfflinePack={handleStartOfflinePack}
            />
          </main>
        </div>
      )}

      {/* VIEW 2: EDITORIAL LEXIS WORKSPACE (/app) */}
      {view === 'workspace' && (
        <div className={`route-stage workspace-route-stage ${routeStageClass}`}>
          <WorkspaceView
            t={t}
            uiLang={langPrefs.uiLang}
            targetLang={langPrefs.targetLang}
            theme={theme}
            onToggleTheme={() => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))}
            onChangeUiLang={handleChangeUiLang}
            onChangeTargetLang={handleChangeTargetLang}
            activeWsTab={activeWsTab}
            onChangeWsTab={setActiveWsTab}
            history={history}
            vocabStats={vocabStats}
            profile={profile}
            onChangeProfile={setProfile}
            hasAnyApiKey={hasAnyApiKey}
            hasBrowserKey={hasBrowserKey}
            serverKeyConfigured={serverConfig.serverKeyConfigured}
            llmConfig={llmConfig}
            freeRemaining={freeRemaining}
            isKeyBannerHidden={isKeyBannerHidden}
            onDismissKeyBanner={handleDismissKeyBanner}
            pendingResume={pendingResume}
            onResumeSession={handleResumeSession}
            onDismissResume={handleDismissResume}
            onNavigateLanding={navigateToLanding}
            onOpenNewSession={() => {
              setError(null)
              setErrorCode('')
              setValidationIssues([])
              setSelectedPackId(null)
              setIsNewSessionOpen(true)
            }}
            onOpenApiDrawer={() => setIsApiDrawerOpen(true)}
            onOpenSessionDrawer={(item) => {
              setSelectedSessionItem(item)
              setIsSessionDrawerOpen(true)
            }}
            onResumeHistorySession={handleResumeHistorySession}
            onDeleteSession={handleDeleteHistorySession}
            onStartOfflinePack={handleStartOfflinePack}
            onPracticeWeakWords={handlePracticeWords}
            onStartWithWords={handlePracticeWords}
            onImportBackup={handleImportBackup}
            onResetAllData={handleResetAllData}
            isAnyOverlayOpen={isAnyOverlayOpen}
          />
        </div>
      )}

      {/* Active Session Header (only during lessons) */}
      {isSession && (
        <HeaderBar
          t={t}
          view={view}
          currentStep={currentStep}
          isFocusMode={isFocusMode}
          onToggleFocus={() => setIsFocusMode(true)}
          theme={theme}
          onToggleTheme={() => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'))}
          uiLang={langPrefs.uiLang}
          onChangeUiLang={handleChangeUiLang}
          sessionStartTime={sessionStartTime}
          elapsed={elapsed}
          session={session}
          step1CorrectCount={step1CorrectCount}
          recallScore={recallScore}
          onOpenWorkspace={navigateToWorkspace}
          onRequestExit={handleRequestExit}
        />
      )}

      {isFocusMode && isSession && (
        <button
          type="button"
          className="focus-exit-pill"
          onClick={() => setIsFocusMode(false)}
          title={`${t.navExitFocus} (Esc / F)`}
        >
          <span>✕ {t.navExitFocus}</span>
          <kbd className="kbd-badge">F</kbd>
        </button>
      )}

      {/* VIEW 3: ACTIVE LESSON WORKSPACE (STEP 1-3 & RESULTS with blurFadeIn transition) */}
      {isSession && (
        <main className="app-workspace">
          <div key={currentStep} className="step-transition-stage anim-blur-fade">
            {currentStep === 'STEP_1' && session && (
              <Step1Scan
                t={t}
                session={session}
                definitions={orderedDefinitions}
                userMatches={userMatches}
                passageFontSize={passageFontSize}
                onChangeFontSize={setPassageFontSize}
                focusedDefIdx={focusedDefIdx}
                onFocusDef={setFocusedDefIdx}
                onBlurDef={() => setFocusedDefIdx(-1)}
                onDefChange={handleDefMatchChange}
                onDefKeyDown={handleStep1KeyDown}
                step1InputsRef={step1InputsRef}
                defItemsRef={defItemsRef}
              />
            )}

            {currentStep === 'STEP_2' && session && (
              <Step2Collocations
                t={t}
                session={session}
                hidePrepositions={hidePrepositions}
                revealedPreps={revealedPreps}
                onToggleHidePrepositions={toggleHidePrepositions}
                onToggleCardPrep={toggleCardPrep}
              />
            )}

            {currentStep === 'STEP_3' && session && (
              <Step3Recall
                t={t}
                session={session}
                questions={orderedRecallQuestions}
                recallAnswers={recallAnswers}
                onRecallChange={handleRecallChange}
                onRecallKeyDown={handleStep3KeyDown}
                step3InputsRef={step3InputsRef}
              />
            )}

            {currentStep === 'RESULTS' && session && (
              <ResultsView
                t={t}
                session={session}
                rawLesson={rawLesson}
                recallAnswers={recallAnswers}
                recallScore={recallScore}
                elapsed={elapsed}
                onRestart={handleExitToWorkspace}
                onRetryRecall={() => {
                  setSessionMeta(prev => ({ ...prev, preserveCompleted: true }))
                  setRecallAnswers({})
                  setSessionStartTime(Date.now())
                  setElapsed(0)
                  enterStep3(session.recallQuestions)
                }}
                onPracticeMissed={handlePracticeWords}
                restartBtnRef={restartBtnRef}
              />
            )}
          </div>
        </main>
      )}

      {/* Step 1 Question Palette Footer */}
      {isSession && currentStep === 'STEP_1' && session && (
        <footer className={`question-palette ${isFocusMode ? 'footer-hidden' : ''}`}>
          <div className="palette-left">
            <span className="palette-label">{t.step1PaletteLabel}</span>
          </div>
          <div className="palette-nums">
            {orderedDefinitions.map((def, idx) => {
              const isSolved = isStep1AnswerMatch(userMatches[def.id] || '', def)
              const isActive = focusedDefIdx === idx
              return (
                <button
                  key={def.id}
                  type="button"
                  className={`palette-btn ${isSolved ? 'solved' : ''} ${isActive ? 'active' : ''}`}
                  onClick={() => navigateStep1(idx)}
                  title={`${t.step1PaletteLabel} ${idx + 1}`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>
          <div className="palette-right">
            <span className="palette-nav-hint">{t.step1CheckHint}</span>
            {isStep1Complete ? (
              <button
                ref={step1ContinueRef}
                type="button"
                className="btn-primary palette-continue"
                onClick={() => setCurrentStep('STEP_2')}
              >
                <span>{t.step1Continue}</span>
                <kbd className="kbd-badge cta">↵</kbd>
              </button>
            ) : (
              <button ref={step1ContinueRef} type="button" className="btn-ghost palette-continue" disabled>
                <span>{step1CorrectCount} / {orderedDefinitions.length}</span>
              </button>
            )}
          </div>
        </footer>
      )}

      {/* Bottom Footer Bar (Steps 2, 3, Results) */}
      {isSession && currentStep !== 'STEP_1' && currentStep !== 'INPUT' && (
        <footer className={`app-footer-bar ${isFocusMode ? 'footer-hidden' : ''}`}>
          <div className="footer-left">
            {currentStep === 'STEP_2' && (
              <button type="button" className="btn-ghost" onClick={() => setCurrentStep('STEP_1')}>
                ← {t.navBack}
              </button>
            )}
            {currentStep === 'STEP_3' && (
              <button type="button" className="btn-ghost" onClick={handleRequestExit}>
                ← {t.navExitSession}
              </button>
            )}
          </div>

          <div className="footer-center">
            <div className="footer-step-chain">
              {STEPS.filter(s => s.id !== 'INPUT').map((step, idx, arr) => {
                const stepIdx = STEPS.findIndex(s => s.id === step.id)
                const isActive = currentStep === step.id
                const isDone = currentStepIdx > stepIdx
                return (
                  <div key={step.id} className="progress-step">
                    <div className="progress-step-inner">
                      <div className={`progress-dot ${isActive ? 'active' : isDone ? 'done' : ''}`} />
                      <span className={`progress-label ${isActive ? 'active' : ''}`}>{t.stepLabels[step.id]}</span>
                    </div>
                    {idx < arr.length - 1 && <div className="progress-line" />}
                  </div>
                )
              })}
            </div>
            <span className="footer-step-mobile">
              {t.mobileStepCounter(Math.min(3, Math.max(1, currentStepIdx)), 3)}
            </span>
          </div>

          <div className="footer-right">
            {currentStep === 'STEP_2' && (
              <button
                ref={step2LockRef}
                type="button"
                className="btn-lock"
                onClick={() => enterStep3(session?.recallQuestions)}
              >
                <span>{t.step2LockBtn}</span>
                <kbd className="kbd-badge cta">↵</kbd>
              </button>
            )}

            {currentStep === 'STEP_3' && (
              <button
                ref={step3FinishRef}
                type="button"
                className={isStep3Complete ? 'btn-primary' : 'btn-ghost'}
                onClick={finishToResults}
              >
                <span>{isStep3Complete ? t.step3FinishBtn : t.step3GiveUpBtn}</span>
                {isStep3Complete && <kbd className="kbd-badge cta">↵</kbd>}
              </button>
            )}
          </div>
        </footer>
      )}

      {/* TopDrawer 1: New Session Launcher */}
      <NewSessionDrawer
        t={t}
        isOpen={isNewSessionOpen}
        isApiDrawerOpen={isApiDrawerOpen}
        onClose={() => setIsNewSessionOpen(false)}
        uiLang={langPrefs.uiLang}
        targetLang={langPrefs.targetLang}
        onChangeTargetLang={handleChangeTargetLang}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        selectedPackId={selectedPackId}
        onSelectPack={setSelectedPackId}
        onStartOfflinePack={handleStartOfflinePack}
        inputText={inputText}
        onChangeInputText={(val) => {
          setInputText(val)
          setValidationIssues([])
          setError(null)
          setErrorCode('')
        }}
        wordsList={wordsList}
        hasInvalidChars={hasInvalidChars}
        validationIssues={validationIssues}
        onRemoveInvalidWords={handleRemoveInvalidWords}
        error={error}
        errorCode={errorCode}
        onStartCustom={handleStartCustom}
        hasBrowserKey={hasBrowserKey}
        llmConfig={llmConfig}
        freeRemaining={freeRemaining}
        isKeyBannerHidden={isKeyBannerHidden}
        onDismissKeyBanner={handleDismissKeyBanner}
        onOpenApiDrawer={() => setIsApiDrawerOpen(true)}
        textareaRef={textareaRef}
      />

      {/* TopDrawer 2: Session Quick Actions (on clicking any Sessions row) */}
      <SessionActionsDrawer
        t={t}
        uiLang={langPrefs.uiLang}
        targetLang={langPrefs.targetLang}
        isOpen={isSessionDrawerOpen}
        sessionItem={selectedSessionItem}
        onClose={() => setIsSessionDrawerOpen(false)}
        onReviewSession={handleReviewFromHistory}
        onRetryRecall={handleRetryRecallFromHistory}
        onPracticeMissed={handlePracticeWords}
        onDeleteSession={(id) => setHistory(deleteHistorySession(id))}
      />

      {/* TopDrawer 3: API Key Settings & Verification (BYOK) */}
      <ApiKeyDrawer
        t={t}
        isOpen={isApiDrawerOpen}
        onClose={() => setIsApiDrawerOpen(false)}
        llmConfig={llmConfig}
        onSaveConfig={handleSaveApiConfig}
        providers={serverConfig.providers}
        zOffset={isNewSessionOpen ? 1 : 0}
      />

      {/* Exit Session Confirmation Modal (active lesson safety dialog) */}
      <ExitConfirmModal
        t={t}
        isOpen={isExitModalOpen}
        onContinue={() => setIsExitModalOpen(false)}
        onSaveAndExit={handleSaveAndExit}
      />
    </div>
  )
}
