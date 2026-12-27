import { useCallback, useEffect, useRef, useState } from "react"
import {
  PICTURE_MATCH_LEVELS,
  createShuffledDeck,
  playGameSound,
  type ShuffledMatchCard,
} from "./pictureMatchData"
import "./PictureMatchingGame.css"

export type PictureMatchCompletionPayload = {
  levelId: string
  levelNumber: number
  earnedStars: number
  levelScore: number
  matchedPairs: number
  mistakes: number
  hintsUsed: number
  allLevelsCount: number
}

export type PictureMatchLevelResult = {
  addedStars: number
  addedPoints: number
  wasAlreadyCompleted: boolean
}

type PictureMatchingGameProps = {
  completedLevelIds: string[]
  totalPoints: number
  onCompleteLevel: (payload: PictureMatchCompletionPayload) => PictureMatchLevelResult
  onReturnToGames: () => void
}

const MAX_HINTS_PER_LEVEL = 2
const POINTS_PER_MATCH = 20
const HINT_PENALTY_POINTS = 5

function calculateStars(mistakes: number, hintsUsed: number) {
  if (mistakes === 0 && hintsUsed === 0) return 3
  if (mistakes <= 2 && hintsUsed <= 1) return 2
  return 1
}

export default function PictureMatchingGame({
  completedLevelIds,
  totalPoints,
  onCompleteLevel,
  onReturnToGames,
}: PictureMatchingGameProps) {
  const [levelIndex, setLevelIndex] = useState(0)
  const level = PICTURE_MATCH_LEVELS[levelIndex]

  const [cards, setCards] = useState<ShuffledMatchCard[]>(() => createShuffledDeck(PICTURE_MATCH_LEVELS[0]))
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([])
  const [justMatchedPairId, setJustMatchedPairId] = useState<string | null>(null)
  const [mismatchCardIds, setMismatchCardIds] = useState<string[]>([])
  const [hintPairId, setHintPairId] = useState<string | null>(null)
  const [isCompleting, setIsCompleting] = useState(false)

  const [levelScore, setLevelScore] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [feedbackMessage, setFeedbackMessage] = useState("එකිනෙකට ගැළපෙන පින්තූර දෙක තෝරා ගළපන්න.")
  const [feedbackTone, setFeedbackTone] = useState<"neutral" | "success" | "mismatch" | "hint">("neutral")

  const [levelCompleted, setLevelCompleted] = useState(false)
  const [completionReward, setCompletionReward] = useState<PictureMatchLevelResult | null>(null)

  const mismatchTimerRef = useRef<number | null>(null)
  const hintTimerRef = useRef<number | null>(null)
  const matchCelebrationTimerRef = useRef<number | null>(null)
  const completionTimerRef = useRef<number | null>(null)

  const clearTransientTimers = useCallback(() => {
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current)
      mismatchTimerRef.current = null
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
    if (matchCelebrationTimerRef.current !== null) {
      window.clearTimeout(matchCelebrationTimerRef.current)
      matchCelebrationTimerRef.current = null
    }
  }, [])

  const clearAllTimers = useCallback(() => {
    clearTransientTimers()
    if (completionTimerRef.current !== null) {
      window.clearTimeout(completionTimerRef.current)
      completionTimerRef.current = null
    }
  }, [clearTransientTimers])

  useEffect(() => {
    return () => clearAllTimers()
  }, [clearAllTimers])

  const startLevel = useCallback(
    (nextIndex: number) => {
      clearAllTimers()
      const targetLevel = PICTURE_MATCH_LEVELS[nextIndex]
      setLevelIndex(nextIndex)
      setCards(createShuffledDeck(targetLevel))
      setSelectedCardId(null)
      setMatchedPairIds([])
      setJustMatchedPairId(null)
      setMismatchCardIds([])
      setHintPairId(null)
      setIsCompleting(false)
      setLevelScore(0)
      setMistakes(0)
      setHintsUsed(0)
      setLevelCompleted(false)
      setCompletionReward(null)
      setFeedbackTone("neutral")
      setFeedbackMessage("එකිනෙකට ගැළපෙන පින්තූර දෙක තෝරා ගළපන්න.")
    },
    [clearAllTimers],
  )

  const totalPairs = level.items.length
  const matchedPairsCount = matchedPairIds.length
  const hintsLeft = Math.max(0, MAX_HINTS_PER_LEVEL - hintsUsed)
  const progressPercent = Math.round((matchedPairsCount / totalPairs) * 100)
  const earnedStars = calculateStars(mistakes, hintsUsed)

  function handleCardClick(card: ShuffledMatchCard) {
    if (isCompleting || levelCompleted) return
    if (matchedPairIds.includes(card.pairId)) return

    // Clear any lingering mismatch or hint highlight when the learner taps freely.
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current)
      mismatchTimerRef.current = null
    }
    if (mismatchCardIds.length > 0) {
      setMismatchCardIds([])
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current)
      hintTimerRef.current = null
    }
    if (hintPairId !== null) {
      setHintPairId(null)
    }

    // Allow deselecting the currently selected first card so students can change selection freely.
    if (selectedCardId === card.id) {
      setSelectedCardId(null)
      setFeedbackTone("neutral")
      setFeedbackMessage("එකිනෙකට ගැළපෙන පින්තූර දෙක තෝරා ගළපන්න.")
      return
    }

    if (selectedCardId === null) {
      playGameSound("flip", soundEnabled)
      setSelectedCardId(card.id)
      setFeedbackTone("neutral")
      setFeedbackMessage(`"${card.label}" තෝරාගත්තා — දැන් එයට සමාන අනෙක් පින්තූරය තෝරන්න.`)
      return
    }

    const firstCard = cards.find((item) => item.id === selectedCardId)
    if (!firstCard) {
      setSelectedCardId(card.id)
      return
    }

    if (firstCard.pairId === card.pairId) {
      const nextMatched = [...matchedPairIds, card.pairId]
      const nextScore = levelScore + POINTS_PER_MATCH
      setMatchedPairIds(nextMatched)
      setJustMatchedPairId(card.pairId)
      setLevelScore(nextScore)
      setSelectedCardId(null)
      setFeedbackTone("success")
      setFeedbackMessage("නියමයි! හරියට ගැළපුවා!")
      playGameSound("match", soundEnabled)

      if (matchCelebrationTimerRef.current !== null) {
        window.clearTimeout(matchCelebrationTimerRef.current)
      }

      if (nextMatched.length >= totalPairs) {
        const finalStars = calculateStars(mistakes, hintsUsed)
        const isFinalLevel = levelIndex === PICTURE_MATCH_LEVELS.length - 1
        setIsCompleting(true)
        completionTimerRef.current = window.setTimeout(() => {
          completionTimerRef.current = null
          setJustMatchedPairId(null)
          const reward = onCompleteLevel({
            levelId: level.id,
            levelNumber: level.number,
            earnedStars: finalStars,
            levelScore: nextScore,
            matchedPairs: nextMatched.length,
            mistakes,
            hintsUsed,
            allLevelsCount: PICTURE_MATCH_LEVELS.length,
          })
          setCompletionReward(reward)
          setLevelCompleted(true)
          setIsCompleting(false)
          playGameSound(isFinalLevel ? "gameComplete" : "levelComplete", soundEnabled)
        }, 620)
      } else {
        matchCelebrationTimerRef.current = window.setTimeout(() => {
          matchCelebrationTimerRef.current = null
          setJustMatchedPairId(null)
        }, 520)
      }
      return
    }

    // Gentle visual warning for mismatch while keeping all pictures visible and clickable.
    setSelectedCardId(null)
    setMismatchCardIds([firstCard.id, card.id])
    setMistakes((count) => count + 1)
    setFeedbackTone("mismatch")
    setFeedbackMessage("ආයෙත් උත්සාහ කරමු!")
    playGameSound("mismatch", soundEnabled)

    mismatchTimerRef.current = window.setTimeout(() => {
      mismatchTimerRef.current = null
      setMismatchCardIds([])
    }, 780)
  }

  function handleHint() {
    if (isCompleting || levelCompleted || hintsLeft <= 0 || hintPairId !== null) return

    const unmatchedItem = level.items.find((item) => !matchedPairIds.includes(item.pairId))
    if (!unmatchedItem) return

    clearTransientTimers()
    setSelectedCardId(null)
    setMismatchCardIds([])
    setHintPairId(unmatchedItem.pairId)
    setHintsUsed((count) => count + 1)
    setLevelScore((score) => Math.max(0, score - HINT_PENALTY_POINTS))
    setFeedbackTone("hint")
    setFeedbackMessage(`ඉඟියක් බලන්න! 💡 "${unmatchedItem.label}" පින්තූර දෙක තෝරා ගළපන්න.`)
    playGameSound("hint", soundEnabled)

    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null
      setHintPairId(null)
    }, 1500)
  }

  const allLevelsDoneAfterThis =
    completedLevelIds.length >= PICTURE_MATCH_LEVELS.length ||
    (levelIndex === PICTURE_MATCH_LEVELS.length - 1 && levelCompleted)

  return (
    <div className="pmg-container" lang="si-LK">
      <header className="games-active-header pmg-top-header">
        <button className="games-back-button" type="button" onClick={onReturnToGames}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
            <path d="M9 12h12" />
          </svg>
          ක්‍රීඩා ලැයිස්තුවට ආපසු
        </button>

        <div className="games-active-title pmg-title-block">
          <h1>පින්තූර ගළපමු</h1>
        </div>

        <div className="pmg-header-controls">
          <button
            type="button"
            className={`pmg-sound-button${soundEnabled ? " is-on" : ""}`}
            aria-pressed={soundEnabled}
            onClick={() => setSoundEnabled((on) => !on)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {soundEnabled ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <path d="m22 9-6 6m0-6 6 6" />
              )}
            </svg>
            <span>{soundEnabled ? "ශබ්දය ඇත" : "නිශ්ශබ්දයි"}</span>
          </button>

          {!levelCompleted && (
            <button
              type="button"
              className="pmg-hint-button"
              onClick={handleHint}
              disabled={isCompleting || hintsLeft <= 0 || hintPairId !== null}
            >
              <span>ඉඟියක් 💡</span>
              <span className="pmg-hint-badge">{hintsLeft}/{MAX_HINTS_PER_LEVEL}</span>
            </button>
          )}
        </div>
      </header>

      {levelCompleted ? (
        <section
          className={`games-result-card games-result-card--celebration pmg-completion-screen${earnedStars === 3 ? " is-perfect" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div className="games-result-confetti" aria-hidden="true">
            {Array.from({ length: 24 }, (_, index) => (
              <span
                key={index}
                style={{
                  left: `${(index * 41) % 100}%`,
                  animationDelay: `${-((index % 8) * 0.4)}s`,
                  animationDuration: `${3.6 + (index % 4) * 0.45}s`,
                }}
              />
            ))}
          </div>

          <div className="games-result-celebration-card pmg-completion-card">
            <div className="games-result-top-stars" aria-label={`ලැබුණු තරු ${earnedStars} / 3`}>
              {[1, 2, 3].map((starNumber) => (
                <span
                  key={starNumber}
                  className={`games-result-top-star${starNumber <= earnedStars ? " is-earned" : " pmg-star-dim"}`}
                >
                  ★
                </span>
              ))}
            </div>

            <h2>{levelIndex === PICTURE_MATCH_LEVELS.length - 1 ? "සුපිරිම ජයක්! 🏆" : "නියමයි! 🎉"}</h2>
            <p className="games-result-celebration-subtitle">
              {levelIndex === PICTURE_MATCH_LEVELS.length - 1
                ? "ඔයා මට්ටම් 4ම සාර්ථකව සම්පූර්ණ කළා!"
                : "ඔයා සියලුම පින්තූර නිවැරදිව ගැළපුවා!"}
            </p>

            <div className="games-result-score-block">
              <span>{level.label} · මේ වටයේ ලකුණු</span>
              <strong className="games-result-score games-result-celebration-score">{levelScore}</strong>
            </div>

            <div className="pmg-completion-stats">
              <div className="pmg-completion-stat is-green">
                <span>ගැළපූ යුගල</span>
                <strong>{matchedPairsCount} / {totalPairs}</strong>
              </div>
              <div className="pmg-completion-stat is-rose">
                <span>වැරදි</span>
                <strong>{mistakes}</strong>
              </div>
              <div className="pmg-completion-stat is-amber">
                <span>භාවිත ඉඟි</span>
                <strong>{hintsUsed}</strong>
              </div>
              <div className="pmg-completion-stat is-purple">
                <span>ලැබුණු තරු</span>
                <strong>{earnedStars}</strong>
              </div>
            </div>

            <p className="pmg-reward-note">
              {completionReward?.wasAlreadyCompleted
                ? `නැවත පුහුණු වටයකි · අමතර ලකුණු එකතු නොවේ (මුළු ලකුණු: ${totalPoints})`
                : `මුළු ජයග්‍රහණ ලකුණු +${completionReward?.addedPoints ?? levelScore} සහ තරු +${completionReward?.addedStars ?? earnedStars} එකතු විය!`}
            </p>

            <div className="games-result-actions games-result-celebration-actions">
              {levelIndex < PICTURE_MATCH_LEVELS.length - 1 ? (
                <button
                  className="games-primary-button"
                  type="button"
                  onClick={() => startLevel(levelIndex + 1)}
                >
                  ඊළඟ මට්ටම →
                </button>
              ) : (
                <button
                  className="games-primary-button"
                  type="button"
                  onClick={() => startLevel(0)}
                >
                  මට්ටම 01 සිට අරඹමු
                </button>
              )}
              <button
                className="games-secondary-button"
                type="button"
                onClick={() => startLevel(levelIndex)}
              >
                නැවත ක්‍රීඩා කරමු
              </button>
              <button
                className="games-secondary-button"
                type="button"
                onClick={onReturnToGames}
              >
                ක්‍රීඩා ලැයිස්තුවට
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="pmg-board-shell" aria-label="පින්තූර ගැළපීමේ ක්‍රීඩා පුවරුව">
          <span className="pmg-board-cloud pmg-board-cloud--left" aria-hidden="true" />
          <span className="pmg-board-cloud pmg-board-cloud--right" aria-hidden="true" />
          <span className="pmg-board-sparkle pmg-board-sparkle--one" aria-hidden="true">✦</span>
          <span className="pmg-board-sparkle pmg-board-sparkle--two" aria-hidden="true">★</span>
          <span className="pmg-board-sparkle pmg-board-sparkle--three" aria-hidden="true">✦</span>
          <span className="pmg-board-sparkle pmg-board-sparkle--four" aria-hidden="true">✧</span>

          <div className="pmg-info-bar">
            <div className="pmg-level-tabs" role="tablist" aria-label="ක්‍රීඩා මට්ටම්">
              {PICTURE_MATCH_LEVELS.map((lvl, idx) => {
                const isDone = completedLevelIds.includes(lvl.id)
                const isCurrent = idx === levelIndex
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className={`pmg-level-pill${isCurrent ? " is-active" : ""}${isDone ? " is-done" : ""}`}
                    onClick={() => startLevel(idx)}
                  >
                    <span>{lvl.label}</span>
                    <small>{lvl.category}</small>
                    {isDone && <em aria-label="සම්පූර්ණයි">✓</em>}
                  </button>
                )
              })}
            </div>

            <div className="pmg-metrics" aria-label="ක්‍රීඩා තත්ත්වය">
              <div className="pmg-metric-chip is-pairs">
                <span className="pmg-metric-dot" aria-hidden="true" />
                <span>ගැළපූ යුගල</span>
                <strong>{matchedPairsCount} / {totalPairs}</strong>
              </div>
              <div className="pmg-metric-chip is-score">
                <span className="pmg-metric-dot" aria-hidden="true" />
                <span>ලකුණු</span>
                <strong>{levelScore}</strong>
              </div>
              <div className="pmg-metric-chip is-mistakes">
                <span className="pmg-metric-dot" aria-hidden="true" />
                <span>වැරදි</span>
                <strong>{mistakes}</strong>
              </div>
            </div>
          </div>

          <div className="pmg-progress-row">
            <div
              className="pmg-progress-track"
              role="progressbar"
              aria-label="මට්ටමේ ප්‍රගතිය"
              aria-valuemin={0}
              aria-valuemax={totalPairs}
              aria-valuenow={matchedPairsCount}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>
            <span className="pmg-progress-percent">{progressPercent}%</span>
          </div>

          <div className={`pmg-instruction-bar is-${feedbackTone}`} role="status" aria-live="polite">
            <span className="pmg-instruction-icon" aria-hidden="true">
              {feedbackTone === "success" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 4.5 4.5L19 7" />
                </svg>
              ) : feedbackTone === "mismatch" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <path d="M21 3v6h-6" />
                </svg>
              ) : feedbackTone === "hint" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18h6M10 21h4" />
                  <path d="M8.5 14.5A6.5 6.5 0 1 1 15.5 14.5c-.8.7-1.2 1.4-1.4 2.5h-4.2c-.2-1.1-.6-1.8-1.4-2.5Z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 11V6a2 2 0 0 0-4 0v5" />
                  <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                  <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                  <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.5L3.4 16a2 2 0 0 1 2.8-2.8L8 15" />
                </svg>
              )}
            </span>
            <p className="pmg-instruction-text">{feedbackMessage}</p>
            <span className="pmg-instruction-sparkles" aria-hidden="true">
              <span>✦</span>
              <span>★</span>
            </span>
          </div>

          <div className="pmg-card-grid" role="group" aria-label={`${level.label} පින්තූර කාඩ් 8`}>
            {cards.map((card) => {
              const isMatched = matchedPairIds.includes(card.pairId)
              const isSelected = selectedCardId === card.id
              const isHinted = hintPairId === card.pairId
              const isMismatched = mismatchCardIds.includes(card.id)
              const isJustMatched = justMatchedPairId === card.pairId

              const cardClasses = [
                "pmg-card",
                `pmg-card--${card.theme}`,
                isSelected ? "is-selected" : "",
                isMatched ? "is-matched" : "",
                isJustMatched ? "is-just-matched" : "",
                isMismatched ? "is-mismatched" : "",
                isHinted ? "is-hinted" : "",
              ].filter(Boolean).join(" ")

              return (
                <button
                  key={card.id}
                  type="button"
                  className={cardClasses}
                  onClick={() => handleCardClick(card)}
                  disabled={isCompleting || isMatched}
                  aria-pressed={isSelected || isMatched}
                  aria-label={`${card.label} පින්තූරය${isMatched ? " (ගැළපී ඇත)" : isSelected ? " (තෝරා ඇත)" : ""}`}
                >
                  <span className="pmg-card-illustration">
                    {card.renderIllustration()}
                  </span>
                  <span className="pmg-card-label">{card.label}</span>
                  {isSelected && !isMatched && (
                    <span className="pmg-selected-tag" aria-hidden="true">තෝරාගත්තා</span>
                  )}
                  {isMatched && <span className="pmg-match-badge" aria-hidden="true">✓</span>}
                  {isJustMatched && (
                    <>
                      <span className="pmg-match-spark pmg-match-spark--one" aria-hidden="true">★</span>
                      <span className="pmg-match-spark pmg-match-spark--two" aria-hidden="true">✦</span>
                    </>
                  )}
                </button>
              )
            })}
          </div>

          {allLevelsDoneAfterThis && (
            <p className="pmg-all-done-note">
              සියලුම මට්ටම් 4ම සම්පූර්ණයි! ඕනෑම මට්ටමක් තෝරා නැවත පුහුණු විය හැක.
            </p>
          )}
        </section>
      )}
    </div>
  )
}
