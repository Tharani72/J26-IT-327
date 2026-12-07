import { useEffect, useState } from "react"
import SiteNavbar from "../../../components/navigation/SiteNavbar"
import {
  LEARNING_LESSONS_NAVIGATION_STARTED_AT_KEY,
  StudentDashboardLoading,
  StudentDashboardSidebar,
  type SidebarIconName,
} from "./StudentDashboard"
import aiPredictionIcon from "../Images/AI Icon.png"
import ayannaSignImage from "../Images/Sign අ_1.png"
import mangoImage from "../Images/Mango.png"
import elephantImage from "../Images/Elephant.png"
import skyImage from "../Images/sky.png"
import aSignImage from "../Images/Sing ආ_2.png"
import hoppersImage from "../Images/Hoppers.png"
import grandmotherImage from "../Images/Grand Mother.png"
import chairImage from "../Images/Asanaya.png"
import "./LearningLessons.css"

const vowels = [
  "අ", "ආ", "ඇ", "ඈ", "ඉ", "ඊ", "උ", "ඌ", "ඍ",
  "ඎ", "එ", "ඒ", "ඓ", "ඔ", "ඕ", "ඖ", "අං", "අඃ",
]

const consonants = [
  "ක", "ඛ", "ග", "ඝ", "ඞ", "ඟ", "ච", "ඡ", "ජ", "ඣ", "ඤ", "ඥ", "ඦ",
  "ට", "ඨ", "ඩ", "ඪ", "ණ", "ඬ", "ත", "ථ", "ද", "ධ", "න", "ඳ", "ප",
  "ඵ", "බ", "භ", "ම", "ඹ", "ය", "ර", "ල", "ව", "ශ", "ෂ", "ස", "හ",
  "ළ", "ෆ",
]

const learningModalContent = {
  "අ": {
    title: "අ අකුර ඉගෙන ගනිමු",
    signHeading: "අ අකුරේ සංඥාව",
    relatedHeading: "අ අකුරට අදාළ වචන",
    signImage: ayannaSignImage,
    signAlt: "අ අකුරේ අත් සංඥාව",
    words: [
      { image: mangoImage, alt: "අඹ ගෙඩිය", label: "අඹ", color: "mango" },
      { image: elephantImage, alt: "අලියෙක්", label: "අලියා", color: "elephant" },
      { image: skyImage, alt: "නිල් අහස සහ වලාකුළු", label: "අහස", color: "sky" },
    ],
  },
  "ආ": {
    title: "ආ අකුර ඉගෙන ගනිමු",
    signHeading: "ආ අකුරේ සංඥාව",
    relatedHeading: "ආ අකුරට අදාළ වචන",
    signImage: aSignImage,
    signAlt: "ආ අකුරේ අත් සංඥාව",
    words: [
      { image: hoppersImage, alt: "ආප්ප", label: "ආප්ප", color: "mango" },
      { image: grandmotherImage, alt: "ආච්චි", label: "ආච්චි", color: "elephant" },
      { image: chairImage, alt: "ආසනය", label: "ආසනය", color: "sky" },
    ],
  },
} as const

function hasPendingLessonsNavigation() {
  const startedAt = Number(
    window.sessionStorage.getItem(LEARNING_LESSONS_NAVIGATION_STARTED_AT_KEY),
  )
  const elapsed = Date.now() - startedAt

  return Number.isFinite(startedAt) && startedAt > 0 && elapsed >= 0 && elapsed < 30_000
}

function LearningLessonsRobot() {
  return (
    <div className="learning-lessons-ai-robot-track learning-lessons-ai-robot-track--modal" aria-hidden="true">
      <div className="student-dashboard-loading-robot">
        <img src={aiPredictionIcon} alt="" />
        <span className="student-dashboard-loading-foot student-dashboard-loading-foot--left" />
        <span className="student-dashboard-loading-foot student-dashboard-loading-foot--right" />
        <span className="student-dashboard-loading-shadow" />
      </div>
    </div>
  )
}

function LearningLessons() {
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null)
  const [activeLearningModal, setActiveLearningModal] = useState<keyof typeof learningModalContent | null>(null)
  const [isEntryLoadingVisible, setIsEntryLoadingVisible] = useState(hasPendingLessonsNavigation)
  const [isEntryLoadingFading, setIsEntryLoadingFading] = useState(false)
  const activeModalContent = activeLearningModal
    ? learningModalContent[activeLearningModal]
    : null

  useEffect(() => {
    if (!isEntryLoadingVisible) {
      window.sessionStorage.removeItem(LEARNING_LESSONS_NAVIGATION_STARTED_AT_KEY)
      return
    }

    window.sessionStorage.removeItem(LEARNING_LESSONS_NAVIGATION_STARTED_AT_KEY)
    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = "hidden"
    document.documentElement.style.overflow = "hidden"

    const fadeTimeoutId = window.setTimeout(() => setIsEntryLoadingFading(true), 420)
    const hideTimeoutId = window.setTimeout(() => setIsEntryLoadingVisible(false), 720)

    return () => {
      window.clearTimeout(fadeTimeoutId)
      window.clearTimeout(hideTimeoutId)
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
    }
  }, [isEntryLoadingVisible])

  useEffect(() => {
    if (!activeLearningModal) return

    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = "hidden"
    document.documentElement.style.overflow = "hidden"

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveLearningModal(null)
    }

    window.addEventListener("keydown", closeOnEscape)
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
      window.removeEventListener("keydown", closeOnEscape)
    }
  }, [activeLearningModal])

  function navigateFromLessons(itemId: SidebarIconName) {
    if (itemId !== "lessons") {
      window.location.assign("/student-dashboard")
    }
  }

  function renderLetterGrid(letters: string[]) {
    return (
      <div className="learning-alphabet-grid">
        {letters.map((letter) => (
          <button
            className={`learning-alphabet-card${selectedLetter === letter ? " is-selected" : ""}`}
            key={letter}
            type="button"
            aria-label={`${letter} අකුර තෝරන්න`}
            aria-pressed={selectedLetter === letter}
            onClick={() => {
              setSelectedLetter(letter)
              if (letter === "අ" || letter === "ආ") setActiveLearningModal(letter)
            }}
          >
            <span>{letter}</span>
          </button>
        ))}
      </div>
    )
  }

  return (
    <>
      <SiteNavbar studentProfile />
      <div className="student-dashboard learning-lessons-shell">
        <StudentDashboardSidebar
          activeItem="lessons"
          onNavigate={navigateFromLessons}
        />
        <main className="student-dashboard-content learning-lessons-content" lang="si-LK">
          <header className="learning-alphabet-header">
            <div>
              <h1>සිංහල හෝඩිය ඉගෙන ගනිමු</h1>
              <p className="learning-alphabet-instruction">
                පහළින් කැමති අකුරක් තෝරන්න. එම අකුරේ සංඥාව ඉගෙන ගනිමු!
              </p>
            </div>
            <div className="learning-alphabet-selection" role="status" aria-live="polite">
              <span className="learning-alphabet-selection-icon" aria-hidden="true">✦</span>
              {selectedLetter
                ? <>ඔබ තෝරාගත්තේ <strong>{selectedLetter}</strong></>
                : "අකුරක් තෝරන්න"}
            </div>
          </header>

          <section className="learning-alphabet-section" aria-labelledby="learning-vowels-title">
            <div className="learning-alphabet-section-heading">
              <h2 id="learning-vowels-title">ස්වර අකුරු</h2>
              <span>{vowels.length} අකුරු</span>
            </div>
            {renderLetterGrid(vowels)}
          </section>

          <section className="learning-alphabet-section learning-alphabet-section--consonants" aria-labelledby="learning-consonants-title">
            <div className="learning-alphabet-section-heading">
              <h2 id="learning-consonants-title">ව්‍යංජන අකුරු</h2>
              <span>{consonants.length} අකුරු</span>
            </div>
            {renderLetterGrid(consonants)}
          </section>
        </main>
      </div>

      {isEntryLoadingVisible && (
        <StudentDashboardLoading
          className={`learning-lessons-entry-loading${isEntryLoadingFading ? " is-fading-out" : ""}`}
        />
      )}

      {activeModalContent && (
        <div
          className="learning-ayanna-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveLearningModal(null)
          }}
        >
          <section
            className="learning-ayanna-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="learning-ayanna-title"
          >
            <header className="learning-ayanna-modal-header">
              <div className="learning-ayanna-heading-group">
                <LearningLessonsRobot />
                <div>
                  <span className="learning-ayanna-modal-kicker">අද පාඩම</span>
                  <h2 id="learning-ayanna-title">{activeModalContent.title}</h2>
                </div>
              </div>
              <button
                className="learning-ayanna-close"
                type="button"
                aria-label="ඉවත් වෙන්න"
                title="ඉවත් වෙන්න"
                autoFocus
                onClick={() => setActiveLearningModal(null)}
              >
                ඉවත් වෙන්න
              </button>
            </header>

            <div className="learning-ayanna-modal-content">
              <section className="learning-ayanna-sign-section" aria-labelledby="learning-ayanna-sign-title">
                <h3 id="learning-ayanna-sign-title">{activeModalContent.signHeading}</h3>
                <div className="learning-ayanna-sign-card">
                  <img src={activeModalContent.signImage} alt={activeModalContent.signAlt} />
                </div>
              </section>

              <section className="learning-ayanna-related-section" aria-labelledby="learning-ayanna-related-title">
                <h3 id="learning-ayanna-related-title">{activeModalContent.relatedHeading}</h3>
                <div className="learning-ayanna-word-list">
                  {activeModalContent.words.map((word) => (
                    <figure
                      className={`learning-ayanna-word-card learning-ayanna-word-card--${word.color}`}
                      key={word.label}
                    >
                      <img src={word.image} alt={word.alt} />
                      <figcaption>{word.label}</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

export default LearningLessons
