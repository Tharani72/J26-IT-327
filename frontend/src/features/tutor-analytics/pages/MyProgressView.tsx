import type { AnalyticsSessionRecord, StudentDashboardResponse } from "../studentAnalyticsApi"
import type { StudentDemoProfile } from "../studentDemoData"
import { LearningProgressChart, type LearningProgressDatum } from "./StudentDashboard"
import aiRobotImage from "../Images/my-progress/ai-robot.png"
import studentGirlImage from "../Images/my-progress/student-girl.png"
import aiRecommendationChildImage from "../Images/my-progress/ai-recommendation-child.png"
import educationalDecorImage from "../Images/my-progress/educational-decor.png"
import "./MyProgressView.css"

type MyProgressViewProps = {
  student?: StudentDemoProfile
  dashboard?: StudentDashboardResponse | null
  loadState?: "loading" | "ready" | "error"
  onRetry?: () => void
}

function buildRuleBasedRecommendation(
  sessions: AnalyticsSessionRecord[],
  prediction: StudentDashboardResponse["prediction"] | null,
  loadState: "loading" | "ready" | "error",
) {
  if (loadState === "error") {
    return "විශ්ලේෂණ API දත්ත දැනට ලබාගත නොහැක. සේවාදායකය සම්බන්ධ වූ පසු ඔබේ සැබෑ ඉගෙනුම් නිර්දේශ මෙහි පෙන්වනු ඇත."
  }

  if (!sessions.length) {
    return "නිර්දේශ ලබාදීමට පුහුණු සැසි දත්ත තවම වාර්තා වී නැත. පාඩමක් පුහුණු වීමෙන් පසු නැවත පරීක්ෂා කරන්න."
  }

  const latest = sessions[sessions.length - 1]
  const latestAccuracy = Math.round(latest.gesture_accuracy)
  const latestAttention = Math.round(latest.attention_score)
  const predicted = prediction ? Math.round(prediction.value) : null

  if (latestAttention < 70) {
    return `අවසන් සැසියේ අවධානය ${latestAttention}% කි. කෙටි විවේක ගෙන තිරය දෙස හොඳින් අවධානය යොමු කර සංඥා පුහුණු වෙමු.`
  }

  if (latestAccuracy < 70) {
    return `අවසන් සැසියේ සංඥා නිවැරදිභාවය ${latestAccuracy}% කි. මූලික අත් සංඥා සෙමින් නැවත පුහුණු වීමෙන්${predicted !== null ? ` ඊළඟ සැසියේ ${predicted}% දක්වා` : ""} දියුණු විය හැක.`
  }

  return `නියමයි! අවසන් සැසියේ සංඥා නිවැරදිභාවය ${latestAccuracy}% හා අවධානය ${latestAttention}% කි. මෙම රිද්මය දිගටම පවත්වා ගනිමු.`
}

export default function MyProgressView({
  student,
  dashboard = null,
  loadState = "ready",
  onRetry,
}: MyProgressViewProps) {
  const sessions = dashboard?.sessions ?? []
  const prediction = dashboard?.prediction ?? null

  const learningProgressData: LearningProgressDatum[] = sessions.map((session) => ({
    sessionLabel: `සැසි ${session.session_number}`,
    accuracy: session.gesture_accuracy,
    attention: session.attention_score,
    completion: session.completion_rate,
  }))

  const recommendationText = buildRuleBasedRecommendation(sessions, prediction, loadState)
  const displayName = dashboard?.student.fullName ?? student?.displayName ?? null
  const displayGrade = dashboard?.student.grade ?? student?.grade ?? null

  return (
    <div className="my-progress-page" lang="si-LK">
      <section className="my-progress-banner" aria-labelledby="my-progress-title">
        <div className="my-progress-banner-art my-progress-banner-art--left" aria-hidden="true">
          <img src={aiRobotImage} alt="" />
        </div>

        <div className="my-progress-banner-copy">
          <div className="my-progress-banner-topline">
            <span className="my-progress-banner-pill">OMNISIGN SL · ප්‍රගති වාර්තාව</span>
            {displayName && (
              <span className="my-progress-student-chip">
                {displayName}
                {displayGrade ? ` · ${displayGrade}` : ""}
              </span>
            )}
          </div>
          <h1 id="my-progress-title">මගේ ප්‍රගතිය</h1>
          <p>ඔයාගේ ඉගෙනුම් ගමන, සංඥා නිවැරදිභාවය සහ අවධානය එකම තැනකින් බලන්න.</p>
        </div>

        <div className="my-progress-banner-art my-progress-banner-art--right" aria-hidden="true">
          <img className="my-progress-decor-img" src={educationalDecorImage} alt="" />
          <img className="my-progress-girl-img" src={studentGirlImage} alt="" />
        </div>
      </section>

      <div className="my-progress-main-row">
        <div className="my-progress-chart-slot">
          <LearningProgressChart data={learningProgressData} prediction={prediction} />
        </div>

        <aside className="my-progress-card my-progress-ai-card" aria-labelledby="my-progress-ai-heading">
          <header className="my-progress-card-header">
            <div>
              <h2 id="my-progress-ai-heading">AI ඉගෙනුම් විශ්ලේෂණය</h2>
              <p>
                {prediction
                  ? `${prediction.modelName} · සැසි ${prediction.sourceSessionNumber} අනුව`
                  : "ML අනාවැකි පුවරුව"}
              </p>
            </div>
          </header>

          <div className="my-progress-ai-body">
            <div className="my-progress-ai-prediction-box">
              <div className="my-progress-ai-score-group">
                <span className="my-progress-ai-label">ඊළඟ සැසියේ අපේක්ෂිත නිවැරදිභාවය</span>
                <strong className="my-progress-ai-score">
                  {prediction ? `${prediction.value.toFixed(1)}%` : "—"}
                </strong>
                <span className="my-progress-ai-meta">
                  {prediction ? "ආදර්ශන ML ආකෘති ප්‍රතිදානය" : "API දත්ත ලැබුණු විට පෙන්වයි"}
                </span>
              </div>
              <img
                className="my-progress-ai-illustration"
                src={aiRecommendationChildImage}
                alt="AI ඉගෙනුම් සහායක ළමා රූපය"
              />
            </div>

            <div className="my-progress-ai-recommendation">
              <strong>ඉගෙනුම් උපදෙස</strong>
              <p>{recommendationText}</p>
              {loadState === "error" && onRetry && (
                <button type="button" className="my-progress-retry-button" onClick={onRetry}>
                  නැවත උත්සාහ කරන්න
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
