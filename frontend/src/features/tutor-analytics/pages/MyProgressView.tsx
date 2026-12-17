import type { StudentDashboardResponse } from "../studentAnalyticsApi"
import type { StudentDemoProfile } from "../studentDemoData"
import { LearningProgressChart, type LearningProgressDatum } from "./StudentDashboard"
import aiRobotImage from "../Images/my-progress/ai-robot.png"
import progressGirlImage from "../Images/මගේ ප්‍රගතිය_girl.png"
import "./MyProgressView.css"

type MyProgressViewProps = {
  student?: StudentDemoProfile
  dashboard?: StudentDashboardResponse | null
  loadState?: "loading" | "ready" | "error"
  onRetry?: () => void
}

export default function MyProgressView({
  student,
  dashboard = null,
  loadState = "ready",
  onRetry,
}: MyProgressViewProps) {
  const sessions = dashboard?.sessions ?? []
  const prediction = dashboard?.prediction ?? null

  const learningProgressData: LearningProgressDatum[] = sessions.map((session, index) => ({
    sessionLabel: `සැසි ${index + 1}`,
    accuracy: session.gesture_accuracy,
    attention: session.attention_score,
    completion: session.completion_rate,
  }))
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

        <div className="my-progress-banner-art my-progress-banner-art--right">
          <img className="my-progress-girl-img" src={progressGirlImage} alt="Girl celebrating her learning progress" />
        </div>
      </section>

      <div className="my-progress-main-row">
        <LearningProgressChart
          data={learningProgressData}
          prediction={prediction}
          onRetry={loadState === "error" ? onRetry : undefined}
        />
      </div>
    </div>
  )
}
