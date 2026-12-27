import { useState } from "react"
import signAImage from "../Images/Sign අ_1.png"
import signAaImage from "../Images/Sing ආ_2.png"
import identifyQuestionOneImage from "../Images/අ____1.png"
import identifyQuestionTwoImage from "../Images/ආ______2.png"
import mangoImage from "../Images/Mango.png"
import hoppersImage from "../Images/Hoppers.png"
import pictureMatchCardImage from "../Images/Game_3_picture_match.png"
import playBannerImage from "../Images/Banner_Play_game.png"
import robotImage from "../Images/AI robot 1.png"
import PictureMatchingGame, {
  type PictureMatchCompletionPayload,
  type PictureMatchLevelResult,
} from "./PictureMatchingGame"
import { PICTURE_MATCH_LEVELS } from "./pictureMatchData"
import "./GamesActivitiesView.css"

type GameId = "identify" | "match" | "quiz" | "challenge"

type GameQuestion = {
  prompt: string
  image: string
  imageAlt: string
  caption?: string
  answer: string
  choices: readonly string[]
}

type DailyChallenge = {
  id: string
  title: string
  description: string
  question: GameQuestion
}

type GamesAchievementState = {
  starsEarned: number
  totalPoints: number
  completedGameIds: GameId[]
  dailyChallengeProgress: {
    date: string
    completedChallengeIds: string[]
  }
  pictureMatchProgress?: {
    completedLevelIds: string[]
  }
}

const LETTER_OPTIONS = ["අ", "ආ", "ඇ", "ඈ"] as const

const signQuestions: GameQuestion[] = [
  {
    prompt: "පෙන්වා ඇති අත් සංඥාවට ගැළපෙන අකුර තෝරන්න.",
    image: signAImage,
    imageAlt: "සිංහල අත් සංඥා ඉගෙනුම් නිදර්ශනය",
    answer: "අ",
    choices: LETTER_OPTIONS,
  },
  {
    prompt: "දෙවන අත් සංඥාවට ගැළපෙන අකුර තෝරන්න.",
    image: signAaImage,
    imageAlt: "දෙවන සිංහල අත් සංඥා ඉගෙනුම් නිදර්ශනය",
    answer: "ආ",
    choices: LETTER_OPTIONS,
  },
]

const identifyQuestions: GameQuestion[] = [
  { ...signQuestions[0], image: identifyQuestionOneImage },
  { ...signQuestions[1], image: identifyQuestionTwoImage },
]

const pictureQuestions: GameQuestion[] = [
  {
    prompt: "පින්තූරයේ නමට ගැළපෙන මුල් අකුර තෝරන්න.",
    image: mangoImage,
    imageAlt: "අඹ පින්තූරය",
    caption: "අඹ",
    answer: "අ",
    choices: LETTER_OPTIONS,
  },
  {
    prompt: "පින්තූරයේ නමට ගැළපෙන මුල් අකුර තෝරන්න.",
    image: hoppersImage,
    imageAlt: "ආප්ප පින්තූරය",
    caption: "ආප්ප",
    answer: "ආ",
    choices: LETTER_OPTIONS,
  },
]

const quizQuestions = signQuestions

const dailyChallenges: DailyChallenge[] = [
  {
    id: "daily-sign-letter",
    title: "සංඥා අකුර හඳුනාගන්න",
    description: "අත් සංඥාව බලා එයට ගැළපෙන අකුර තෝරන්න.",
    question: signQuestions[0],
  },
  {
    id: "daily-picture-letter",
    title: "පින්තූරය හා අකුර ගළපන්න",
    description: "ආප්ප පින්තූරයට ගැළපෙන මුල් අකුර තෝරන්න.",
    question: pictureQuestions[1],
  },
]

const gameCards: {
  id: GameId
  title: string
  description: string
  image: string
  imageAlt: string
  accent: "green" | "blue" | "purple" | "yellow"
}[] = [
  {
    id: "identify",
    title: "සංඥාව හඳුනාගන්න",
    description: "අත් සංඥාව බලලා ගැළපෙන සිංහල අකුර තෝරන්න.",
    image: signAImage,
    imageAlt: "",
    accent: "green",
  },
  {
    id: "match",
    title: "අකුර ගළපන්න",
    description: "හුරුපුරුදු පින්තූරයක නමට ගැළපෙන අකුර සොයන්න.",
    image: mangoImage,
    imageAlt: "",
    accent: "blue",
  },
  {
    id: "quiz",
    title: "පින්තූර ගළපමු",
    description: "සමාන පින්තූර සහ ඒවාට අදාළ වචන නිවැරදිව ගළපන්න.",
    image: pictureMatchCardImage,
    imageAlt: "",
    accent: "purple",
  },
  {
    id: "challenge",
    title: "අභියෝගය ජයගන්න",
    description: "අද දවසේ කුඩා ඉගෙනුම් අභියෝග සම්පූර්ණ කරන්න.",
    image: robotImage,
    imageAlt: "",
    accent: "yellow",
  },
]

function localDateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}

function emptyAchievementState(): GamesAchievementState {
  return {
    starsEarned: 0,
    totalPoints: 0,
    completedGameIds: [],
    dailyChallengeProgress: { date: localDateKey(), completedChallengeIds: [] },
    pictureMatchProgress: { completedLevelIds: [] },
  }
}

function isGameId(value: unknown): value is GameId {
  return value === "identify" || value === "match" || value === "quiz" || value === "challenge"
}

function readAchievements(studentId: string): GamesAchievementState {
  const emptyState = emptyAchievementState()
  try {
    const saved = window.localStorage.getItem("omnisign-games-achievements-" + studentId)
    if (!saved) return emptyState
    const value: unknown = JSON.parse(saved)
    if (typeof value !== "object" || value === null) return emptyState
    const candidate = value as Partial<GamesAchievementState>
    if (
      !Number.isSafeInteger(candidate.starsEarned) || (candidate.starsEarned ?? -1) < 0 ||
      !Number.isSafeInteger(candidate.totalPoints) || (candidate.totalPoints ?? -1) < 0 ||
      !Array.isArray(candidate.completedGameIds)
    ) {
      return emptyState
    }

    const daily = candidate.dailyChallengeProgress
    const challengeIds = daily && daily.date === localDateKey() && Array.isArray(daily.completedChallengeIds)
      ? daily.completedChallengeIds.filter((id): id is string =>
        dailyChallenges.some((challenge) => challenge.id === id))
      : []

    const validLevelIds = candidate.pictureMatchProgress?.completedLevelIds
    const completedLevelIds = Array.isArray(validLevelIds)
      ? [...new Set(validLevelIds.filter((id): id is string =>
        PICTURE_MATCH_LEVELS.some((level) => level.id === id)))]
      : []

    return {
      starsEarned: candidate.starsEarned as number,
      totalPoints: candidate.totalPoints as number,
      completedGameIds: [...new Set(candidate.completedGameIds.filter(isGameId))],
      dailyChallengeProgress: { date: localDateKey(), completedChallengeIds: [...new Set(challengeIds)] },
      pictureMatchProgress: { completedLevelIds },
    }
  } catch {
    return emptyState
  }
}

function saveAchievements(studentId: string, state: GamesAchievementState) {
  try {
    window.localStorage.setItem("omnisign-games-achievements-" + studentId, JSON.stringify(state))
  } catch {
    // The games still work if this browser blocks local storage.
  }
}

function GameIcon({ name }: { name: "star" | "games" | "points" | "back" | "check" | "cross" | "restart" }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  }

  if (name === "star") {
    return <svg {...common}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" /></svg>
  }
  if (name === "games") {
    return <svg {...common}><path d="M7 8h10a4 4 0 0 1 3.8 5.2l-1.2 4a2.5 2.5 0 0 1-4.1 1.1L13 16h-2l-2.5 2.3a2.5 2.5 0 0 1-4.1-1.1l-1.2-4A4 4 0 0 1 7 8Z" /><path d="M7 11v4M5 13h4M16.5 12h.01M18.5 14h.01" /></svg>
  }
  if (name === "points") {
    return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M8 14.5c.8 1 2.1 1.5 4 1.5 2 0 3.5-.9 3.5-2.2 0-1.2-1.1-1.8-3.5-2.3s-3.5-1.1-3.5-2.3C8.5 7.9 10 7 12 7c1.6 0 2.8.5 3.6 1.3M12 5.5v13" /></svg>
  }
  if (name === "check") {
    return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>
  }
  if (name === "cross") {
    return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6m0-6-6 6" /></svg>
  }
  if (name === "restart") {
    return <svg {...common}><path d="M20 7v5h-5" /><path d="M19 12a7 7 0 1 1-2-4.9L20 12" /></svg>
  }
  return <svg {...common}><path d="m15 18-6-6 6-6" /><path d="M9 12h12" /></svg>
}

function ResultLaurel({ side }: { side: "left" | "right" }) {
  return (
    <svg className={`games-result-score-laurel games-result-score-laurel--${side}`} viewBox="0 0 54 80" fill="none" aria-hidden="true">
      <path className="games-result-score-laurel-stem" d="M46 75C31 61 21 42 15 12" />
      <path className="games-result-score-laurel-leaf" d="M18 25c-8-2-12-7-13-14 8 1 13 5 16 12" />
      <path className="games-result-score-laurel-leaf" d="M21 34c-8 1-14-2-18-8 7-3 14-1 19 4" />
      <path className="games-result-score-laurel-leaf" d="M25 44c-8 3-15 1-20-4 7-4 14-3 20 1" />
      <path className="games-result-score-laurel-leaf" d="M30 54c-7 4-14 4-20 0 6-5 13-5 19-2" />
      <path className="games-result-score-laurel-leaf" d="M36 64c-6 6-13 7-20 4 5-7 12-8 19-6" />
      <path className="games-result-score-laurel-leaf" d="M16 24c2-8 7-12 14-13-1 8-5 13-12 16" />
      <path className="games-result-score-laurel-leaf" d="M21 36c4-7 10-10 17-9-3 8-8 12-16 13" />
      <path className="games-result-score-laurel-leaf" d="M26 48c5-7 11-9 18-7-4 8-10 11-17 11" />
      <path className="games-result-score-laurel-leaf" d="M32 60c6-6 13-7 19-3-5 7-11 9-18 7" />
    </svg>
  )
}

function gameName(gameId: GameId) {
  return gameCards.find((game) => game.id === gameId)?.title ?? "ක්‍රීඩාව"
}

export default function GamesActivitiesView({ studentId }: { studentId: string }) {
  const [achievements, setAchievements] = useState(() => readAchievements(studentId))
  const [activeGame, setActiveGame] = useState<GameId | null>(null)
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [correctAnswers, setCorrectAnswers] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null)
  const [answerIsCorrect, setAnswerIsCorrect] = useState<boolean | null>(null)
  const [answerMessage, setAnswerMessage] = useState("")
  const [gameFinished, setGameFinished] = useState(false)

  function persistAchievements(next: GamesAchievementState) {
    setAchievements(next)
    saveAchievements(studentId, next)
  }

  function awardCorrectAnswer() {
    persistAchievements({
      ...achievements,
      starsEarned: achievements.starsEarned + 1,
      totalPoints: achievements.totalPoints + 10,
    })
  }

  function completeDailyChallenge(challengeId: string) {
    if (achievements.dailyChallengeProgress.completedChallengeIds.includes(challengeId)) return false

    const completedChallengeIds = [...achievements.dailyChallengeProgress.completedChallengeIds, challengeId]
    const finishedAllToday = dailyChallenges.every((challenge) => completedChallengeIds.includes(challenge.id))
    const completedGameIds = finishedAllToday
      ? [...new Set([...achievements.completedGameIds, "challenge" as const])]
      : achievements.completedGameIds

    persistAchievements({
      ...achievements,
      starsEarned: achievements.starsEarned + 1,
      totalPoints: achievements.totalPoints + 10,
      completedGameIds,
      dailyChallengeProgress: { date: localDateKey(), completedChallengeIds },
    })
    return true
  }

  function completePictureMatchLevel(payload: PictureMatchCompletionPayload): PictureMatchLevelResult {
    const currentCompleted = achievements.pictureMatchProgress?.completedLevelIds ?? []
    if (currentCompleted.includes(payload.levelId)) {
      return { addedStars: 0, addedPoints: 0, wasAlreadyCompleted: true }
    }

    const nextCompletedLevels = [...currentCompleted, payload.levelId]
    const completedAllLevels = nextCompletedLevels.length >= payload.allLevelsCount
    const completedGameIds = completedAllLevels
      ? [...new Set([...achievements.completedGameIds, "quiz" as const])]
      : achievements.completedGameIds

    persistAchievements({
      ...achievements,
      starsEarned: achievements.starsEarned + payload.earnedStars,
      totalPoints: achievements.totalPoints + payload.levelScore,
      completedGameIds,
      pictureMatchProgress: { completedLevelIds: nextCompletedLevels },
    })

    return {
      addedStars: payload.earnedStars,
      addedPoints: payload.levelScore,
      wasAlreadyCompleted: false,
    }
  }

  function markGameFinished(gameId: GameId) {
    if (achievements.completedGameIds.includes(gameId)) return
    persistAchievements({
      ...achievements,
      completedGameIds: [...achievements.completedGameIds, gameId],
    })
  }

  function resetRound() {
    setSelectedAnswer(null)
    setAnswerIsCorrect(null)
    setAnswerMessage("")
  }

  function openGame(gameId: GameId) {
    setActiveGame(gameId)
    setActiveChallengeId(null)
    setQuestionIndex(0)
    setCorrectAnswers(0)
    setGameFinished(false)
    resetRound()
  }

  function returnToGames() {
    setActiveGame(null)
    setActiveChallengeId(null)
    setQuestionIndex(0)
    setCorrectAnswers(0)
    setGameFinished(false)
    resetRound()
  }

  const regularQuestions = activeGame === "identify" ? identifyQuestions : pictureQuestions
  const activeChallenge = dailyChallenges.find((challenge) => challenge.id === activeChallengeId) ?? null
  const question = activeGame === "challenge"
    ? activeChallenge?.question ?? null
    : regularQuestions[questionIndex] ?? null
  const dailyCompletedCount = achievements.dailyChallengeProgress.completedChallengeIds.length

  function chooseAnswer(choice: string) {
    if (!question || selectedAnswer !== null || gameFinished) return
    const isCorrect = choice === question.answer
    setSelectedAnswer(choice)
    setAnswerIsCorrect(isCorrect)

    if (!isCorrect) {
      setAnswerMessage(activeGame === "challenge"
        ? "තව වරක් උත්සාහ කරමු. නිවැරදි පිළිතුර තෝරන්න!"
        : `තව වරක් ඉගෙන ගනිමු! නිවැරදි පිළිතුර ${question.answer}.`)
      return
    }

    if (activeGame === "challenge" && activeChallenge) {
      const earnedToday = completeDailyChallenge(activeChallenge.id)
      setAnswerMessage(earnedToday
        ? "නියමයි! අභියෝගය සම්පූර්ණයි · තරුවක් සහ ලකුණු 10ක් ලබාගත්තා."
        : "හරි! මෙම අභියෝගය අද දිනට දැනටමත් සම්පූර්ණ කරලා.")
      return
    }

    setCorrectAnswers((count) => count + 1)
    awardCorrectAnswer()
    setAnswerMessage("නිවැරදියි! තරුවක් සහ ලකුණු 10ක් ලබාගත්තා.")
  }

  function startChallenge(challengeId: string) {
    setActiveChallengeId(challengeId)
    resetRound()
  }

  function continueAfterAnswer() {
    if (activeGame === "challenge") {
      if (answerIsCorrect) setActiveChallengeId(null)
      resetRound()
      return
    }

    if (!activeGame || !question) return
    if (questionIndex + 1 >= regularQuestions.length) {
      markGameFinished(activeGame)
      setGameFinished(true)
      return
    }

    setQuestionIndex((index) => index + 1)
    resetRound()
  }

  function restartGame() {
    if (!activeGame) return
    setActiveChallengeId(null)
    setQuestionIndex(0)
    setCorrectAnswers(0)
    setGameFinished(false)
    resetRound()
  }

  return (
    <div className="games-activities-page">
      {activeGame === "quiz" ? (
        <PictureMatchingGame
          completedLevelIds={achievements.pictureMatchProgress?.completedLevelIds ?? []}
          totalPoints={achievements.totalPoints}
          onCompleteLevel={completePictureMatchLevel}
          onReturnToGames={returnToGames}
        />
      ) : activeGame ? (
        <>
          <header className="games-active-header">
            <button className="games-back-button" type="button" onClick={returnToGames}>
              <GameIcon name="back" />
              ක්‍රීඩා ලැයිස්තුවට ආපසු
            </button>
            <div className="games-active-title">
              {activeGame !== "identify" && activeGame !== "match" && <span>ක්‍රීඩා හා කටයුතු</span>}
              <h1>{gameName(activeGame)}</h1>
            </div>
            {activeGame !== "challenge" && !gameFinished && (
              <span className="games-session-points">{correctAnswers * 10} ලකුණු</span>
            )}
          </header>

          {activeGame === "challenge" ? (
            activeChallenge ? (
              <section className="games-question-panel games-challenge-question" aria-labelledby="games-question-title">
                <div className="games-question-media">
                  <span className="games-question-count">අද අභියෝගය</span>
                  <img src={activeChallenge.question.image} alt={activeChallenge.question.imageAlt} />
                  {activeChallenge.question.caption && <strong>{activeChallenge.question.caption}</strong>}
                </div>
                <div className="games-question-copy">
                  <h2 id="games-question-title">{activeChallenge.question.prompt}</h2>
                  <p>{activeChallenge.description}</p>
                  <div className="games-answer-grid">
                    {activeChallenge.question.choices.map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        className={answerOptionClass(choice, activeChallenge.question, selectedAnswer)}
                        onClick={() => chooseAnswer(choice)}
                        disabled={selectedAnswer !== null}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                  {selectedAnswer !== null && (
                    <div className={answerIsCorrect ? "games-answer-feedback is-correct" : "games-answer-feedback is-incorrect"} role="status" aria-live="polite">
                      <span>{answerIsCorrect ? "✓" : "↻"}</span>
                      <p>{answerMessage}</p>
                      <button type="button" onClick={continueAfterAnswer}>
                        {answerIsCorrect ? "අභියෝග වෙත ආපසු" : "නැවත උත්සාහ කරන්න"}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            ) : (
              <section className="games-challenge-list" aria-labelledby="daily-challenge-title">
                <div className="games-challenge-list-heading">
                  <div>
                    <span className="games-section-kicker">අද දවසේ ඉලක්ක</span>
                    <h2 id="daily-challenge-title">පුංචි අභියෝග දෙකක්, අලුත් තරු දෙකක්!</h2>
                  </div>
                  <span className="games-challenge-count">{dailyCompletedCount}/{dailyChallenges.length} සම්පූර්ණයි</span>
                </div>
                <div className="games-challenge-grid">
                  {dailyChallenges.map((challenge, index) => {
                    const completed = achievements.dailyChallengeProgress.completedChallengeIds.includes(challenge.id)
                    return (
                      <article className="games-challenge-item" key={challenge.id}>
                        <span className={completed ? "games-challenge-index is-complete" : "games-challenge-index"}>
                          {completed ? <GameIcon name="check" /> : `0${index + 1}`}
                        </span>
                        <div>
                          <h3>{challenge.title}</h3>
                          <p>{challenge.description}</p>
                          <span className={completed ? "games-challenge-status is-complete" : "games-challenge-status"}>
                            {completed ? "අද සම්පූර්ණයි" : "තවම ආරම්භ කර නැත"}
                          </span>
                        </div>
                        <button type="button" onClick={() => startChallenge(challenge.id)}>
                          {completed ? "නැවත පුහුණු වෙමු" : "අභියෝගය අරඹන්න"}
                        </button>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          ) : gameFinished ? (
            <section
              className={activeGame === "identify" || activeGame === "match"
                ? `games-result-card games-result-card--celebration${correctAnswers === regularQuestions.length ? " is-perfect" : ""}`
                : "games-result-card"}
              role="status"
              aria-live="polite"
            >
              {activeGame === "identify" || activeGame === "match" ? (
                <>
                  <div className="games-result-confetti" aria-hidden="true">
                    {Array.from({ length: 28 }, (_, index) => (
                      <span
                        key={index}
                        style={{
                          left: `${(index * 37) % 100}%`,
                          animationDelay: `${-((index % 9) * 0.38)}s`,
                          animationDuration: `${3.7 + (index % 4) * 0.45}s`,
                        }}
                      />
                    ))}
                  </div>
                  <span className="games-result-floating-sparkle games-result-floating-sparkle--one" aria-hidden="true">✦</span>
                  <span className="games-result-floating-sparkle games-result-floating-sparkle--two" aria-hidden="true">✧</span>
                  <span className="games-result-floating-sparkle games-result-floating-sparkle--three" aria-hidden="true">✦</span>
                  <span className="games-result-floating-sparkle games-result-floating-sparkle--four" aria-hidden="true">✧</span>
                  <div className="games-result-celebration-card">
                    <div className="games-result-top-stars" aria-hidden="true">
                      <span className="games-result-top-star">★</span>
                      <span className="games-result-top-star games-result-top-star--center">★</span>
                      <span className="games-result-top-star">★</span>
                    </div>
                    <h2>සුපිරි වැඩක්! 🎉</h2>
                    <p className="games-result-celebration-subtitle">ඔයා ඉතාමත් දක්ෂයි!</p>
                    <div className="games-result-score-block">
                      <span>ඔයාගේ ලකුණු</span>
                      <div className="games-result-score-display">
                        <ResultLaurel side="left" />
                        <strong className="games-result-score games-result-celebration-score">
                          {correctAnswers} / {regularQuestions.length}
                        </strong>
                        <ResultLaurel side="right" />
                      </div>
                    </div>
                    <div className="games-result-celebration-stats">
                      <div className="games-result-stat games-result-stat--correct">
                        <span className="games-result-stat-icon"><GameIcon name="check" /></span>
                        <span className="games-result-stat-label">නිවැරදි පිළිතුරු</span>
                        <strong>{correctAnswers}</strong>
                      </div>
                      <div className="games-result-stat games-result-stat--mistakes">
                        <span className="games-result-stat-icon"><GameIcon name="cross" /></span>
                        <span className="games-result-stat-label">වැරදි පිළිතුරු</span>
                        <strong>{regularQuestions.length - correctAnswers}</strong>
                      </div>
                      <div className="games-result-stat games-result-stat--stars">
                        <span className="games-result-stat-icon"><GameIcon name="star" /></span>
                        <span className="games-result-stat-label">ලැබුණු තරු</span>
                        <strong>{correctAnswers}</strong>
                      </div>
                    </div>
                    <p className="games-result-earned-points"><GameIcon name="points" /><span>ලකුණු {correctAnswers * 10}</span></p>
                    <div className="games-result-actions games-result-celebration-actions">
                      <button className="games-primary-button" type="button" onClick={restartGame}><GameIcon name="restart" />නැවත ක්‍රීඩා කරමු</button>
                      <button className="games-secondary-button" type="button" onClick={returnToGames}><GameIcon name="games" />ක්‍රීඩා ලැයිස්තුවට</button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <span className="games-result-icon"><GameIcon name="star" /></span>
                  <p className="games-section-kicker">හොඳින් කළා!</p>
                  <h2>මේ වටයේ ප්‍රතිඵලය</h2>
                  <strong className="games-result-score">{correctAnswers}/{regularQuestions.length}</strong>
                  <p>නිවැරදි පිළිතුරු {correctAnswers}යි · ලකුණු {correctAnswers * 10}යි · තරු {correctAnswers}යි</p>
                  <div className="games-result-actions">
                    <button className="games-primary-button" type="button" onClick={restartGame}>නැවත ක්‍රීඩා කරමු</button>
                    <button className="games-secondary-button" type="button" onClick={returnToGames}>ක්‍රීඩා ලැයිස්තුවට</button>
                  </div>
                </>
              )}
            </section>
          ) : question ? (
            <section
              className={activeGame === "identify"
                ? "games-question-panel games-question-panel--identify"
                : activeGame === "match"
                  ? "games-question-panel games-question-panel--match"
                  : "games-question-panel"}
              aria-labelledby="games-question-title"
            >
              <div className="games-question-media">
                <span className="games-question-count">ප්‍රශ්නය {questionIndex + 1} / {regularQuestions.length}</span>
                <img src={question.image} alt={question.imageAlt} />
                {question.caption && <strong>{question.caption}</strong>}
              </div>
              <div className="games-question-copy">
                <span className="games-section-kicker">
                  {activeGame === "match" ? "පින්තූරය බලන්න" : "අත් සංඥාව බලන්න"}
                </span>
                <h2 id="games-question-title">{question.prompt}</h2>
                <div className="games-round-progress" role="progressbar" aria-label="ක්‍රීඩා ප්‍රගතිය" aria-valuemin={0} aria-valuemax={regularQuestions.length} aria-valuenow={questionIndex + (selectedAnswer ? 1 : 0)}>
                  <span style={{ width: ((questionIndex + (selectedAnswer ? 1 : 0)) / regularQuestions.length) * 100 + "%" }} />
                </div>
                <div className="games-answer-grid">
                  {question.choices.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className={answerOptionClass(choice, question, selectedAnswer)}
                      onClick={() => chooseAnswer(choice)}
                      disabled={selectedAnswer !== null}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
                {selectedAnswer !== null && (
                  <div className={answerIsCorrect ? "games-answer-feedback is-correct" : "games-answer-feedback is-incorrect"} role="status" aria-live="polite">
                    <span>{answerIsCorrect ? "✓" : "↻"}</span>
                    <p>{answerMessage}</p>
                    <button type="button" onClick={continueAfterAnswer}>
                      {questionIndex + 1 === regularQuestions.length ? "ලකුණු බලමු" : "ඊළඟ ප්‍රශ්නය"}
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <>

          <img
            className="games-welcome-banner-image"
            src={playBannerImage}
            alt="අදත් අලුත් දෙයක් ඉගෙන ගමු! එන්න, විනෝදයෙන් සංඥා ඉගෙන ගනිමු! බලන්න · තෝරන්න · තරු දිනාගන්න"
          />

          <section className="games-card-grid" aria-label="ඉගෙනුම් ක්‍රීඩා">
            {gameCards.map((game, index) => (
              <article className={`games-card games-card--${game.accent}`} key={game.id}>
                <div className="games-card-topline">
                  <span>ක්‍රීඩාව 0{index + 1}</span>
                  <span className="games-card-sparkle" aria-hidden="true">✦</span>
                </div>
                <h2>{game.title}</h2>
                <div className="games-card-art">
                  <img src={game.image} alt={game.imageAlt} />
                </div>
                <p>{game.description}</p>
                <button className="games-play-button" type="button" onClick={() => openGame(game.id)}>
                  සෙල්ලම් කරමු <span aria-hidden="true">→</span>
                </button>
              </article>
            ))}
          </section>

          <section className="games-achievement-panel" aria-labelledby="games-achievements-title">
            <div className="games-achievement-heading">
              <span className="games-achievement-badge" aria-hidden="true">✦</span>
              <div>
                <span>ඔබේ දක්ෂතා</span>
                <h2 id="games-achievements-title">මගේ ජයග්‍රහණ</h2>
              </div>
            </div>
            <div className="games-achievement-stat games-achievement-stat--stars">
              <span className="games-achievement-icon"><GameIcon name="star" /></span>
              <div><strong>{achievements.starsEarned}</strong><span>ලබාගත් තරු</span></div>
            </div>
            <div className="games-achievement-stat games-achievement-stat--games">
              <span className="games-achievement-icon"><GameIcon name="games" /></span>
              <div><strong>{achievements.completedGameIds.length}</strong><span>සම්පූර්ණ කළ ක්‍රීඩා</span></div>
            </div>
            <div className="games-achievement-stat games-achievement-stat--points">
              <span className="games-achievement-icon"><GameIcon name="points" /></span>
              <div><strong>{achievements.totalPoints}</strong><span>මුළු ලකුණු</span></div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function answerOptionClass(choice: string, question: GameQuestion, selectedAnswer: string | null) {
  const classes = ["games-answer-option"]
  if (selectedAnswer !== null && choice === question.answer) classes.push("is-correct")
  else if (choice === selectedAnswer) classes.push("is-incorrect")
  return classes.join(" ")
}
