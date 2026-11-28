/**
 * sessionAdapter.js — transforms raw AI or mock lesson data into App state shape.
 */

export function adaptLesson(lesson, targetLang = 'ru') {
  const matchingList = lesson.step1_matching || lesson.matching || []
  const collocationsList = lesson.step2_collocations || lesson.collocations || []
  const quizList = lesson.step3_quiz || lesson.quiz || []

  const definitions = matchingList.map((item, idx) => {
    const targetWord = (item.target_word || item.targetWord || item.word || '').trim()
    const accepted = Array.isArray(item.accepted_answers) && item.accepted_answers.length > 0
      ? item.accepted_answers.map(a => String(a).trim()).filter(Boolean)
      : [targetWord]

    return {
      id: item.id || `def-${idx + 1}`,
      targetWord,
      acceptableVariants: accepted,
      definition: (item.definition || item.meaning || '').trim(),
    }
  })

  const targetWords = definitions.flatMap(d => d.acceptableVariants).filter(Boolean)

  const collocations = collocationsList.map((item, idx) => {
    const chunk = (item.chunk || item.phrase || item.word || '').trim()
    const langTranslation =
      (item.translations && (item.translations[targetLang] || item.translations.en)) ||
      item.translation ||
      item.russian_translation ||
      item.translationRu ||
      ''

    return {
      id: item.id || `col-${idx + 1}`,
      targetWord: (item.word || item.target_word || item.targetWord || '').trim(),
      chunk,
      translation: langTranslation.trim(),
      preposition: (item.preposition || derivePreposition(chunk)).trim(),
    }
  })

  const recallQuestions = quizList.map((q, idx) => {
    const accepted = Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0
      ? q.accepted_answers
      : Array.isArray(q.acceptableVariants) && q.acceptableVariants.length > 0
        ? q.acceptableVariants
        : [q.correct_word || q.target_word || q.answer || '']

    const cleanedVariants = accepted.map(a => String(a).trim()).filter(Boolean)

    return {
      id: q.id ? `rec-${q.id}` : `rec-${idx + 1}`,
      sentenceBefore: q.sentence_before ?? q.sentenceBefore ?? '',
      sentenceAfter: q.sentence_after ?? q.sentenceAfter ?? '',
      acceptableVariants: cleanedVariants,
      correctWord: q.correctWord || cleanedVariants[0] || '',
    }
  })

  return {
    topic: lesson.topic || 'Academic Context',
    text: lesson.step1_passage || lesson.passage || lesson.text || '',
    targetWords,
    definitions,
    collocations,
    recallQuestions,
    warnings: lesson.warnings || null,
  }
}

/** Extract the last preposition-like word from a chunk string, or return '—' */
export function derivePreposition(chunk) {
  const PREPS = ['to', 'of', 'for', 'on', 'in', 'at', 'by', 'with', 'from', 'into', 'about', 'towards']
  const words = String(chunk || '').toLowerCase().split(/\s+/)
  for (let i = words.length - 1; i >= 0; i--) {
    if (PREPS.includes(words[i])) return words[i]
  }
  return '—'
}
