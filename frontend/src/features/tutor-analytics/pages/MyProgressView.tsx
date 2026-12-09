import type { AnalyticsSessionRecord, StudentDashboardResponse } from "../studentAnalyticsApi"
import type { StudentDemoProfile } from "../studentDemoData"
import aiRobotImage from "../Images/my-progress/ai-robot.png"
import studentGirlImage from "../Images/my-progress/student-girl.png"
import aiRecommendationChildImage from "../Images/my-progress/ai-recommendation-child.png"
import educationalDecorImage from "../Images/my-progress/educational-decor.png"
import "./MyProgressView.css"

export type LetterProgressRecord = {
  letter: string
  accuracy: number
  progress: number
  status: "completed" | "needs-practice"
}

type MyProgressViewProps = {
  student?: StudentDemoProfile
  dashboard?: StudentDashboardResponse | null
  loadState?: "loading" | "ready" | "error"
  letterProgress?: LetterProgressRecord[]
  onRetry?: () => void
}

type SummaryCardItem = {
  id: string
  tone: "green" | "blue" | "yellow" | "purple"
  title: string
  subtitle: string
  value: string
  progress: number | null
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value))
}

function formatSessionDate(recordedAt: string | null, sessionNumber: number) {
  if (!recordedAt) return `සැසි ${sessionNumber}`
  const parsed = new Date(recordedAt)
  if (Number.isNaN(parsed.getTime())) return recordedAt.slice(0, 10)
  return new Intl.DateTimeFormat("si-LK", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed)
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

function SummaryIcon({ id }: { id: SummaryCardItem["id"] }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {id === "completed" && (
        <>
          <path d="M12 6.5C10.4 4.9 8 4 3 4v15c4.8 0 7.3.8 9 2.5 1.7-1.7 4.2-2.5 9-2.5V4c-5 0-7.4.9-9 2.5Z" />
          <path d="M12 6.5v15" />
        </>
      )}
      {id === "accuracy" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
          <path d="m12 12 6-6" />
        </>
      )}
      {id === "attention" && (
        <>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
      {id === "sessions" && (
        <>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4" />
        </>
      )}
    </svg>
  )
}

function ProgressCurveChart({
  sessions,
  prediction,
  loadState,
}: {
  sessions: AnalyticsSessionRecord[]
  prediction: StudentDashboardResponse["prediction"] | null
  loadState: "loading" | "ready" | "error"
}) {
  const recentSessions = sessions.slice(-6)
  const hasPrediction = Boolean(prediction && recentSessions.length)
  const totalSlots = recentSessions.length + (hasPrediction ? 1 : 0)

  const plotLeft = 44
  const plotRight = 590
  const plotTop = 18
  const plotBottom = 152
  const plotWidth = plotRight - plotLeft
  const plotHeight = plotBottom - plotTop

  const xForIndex = (index: number) => {
    if (totalSlots <= 1) return (plotLeft + plotRight) / 2
    return plotLeft + (index / (totalSlots - 1)) * plotWidth
  }

  const yForPercent = (value: number) =>
    plotBottom - (clampPercent(value) / 100) * plotHeight

  const actualPoints = recentSessions.map((session, index) => ({
    label: `සැසි ${session.session_number}`,
    accuracy: clampPercent(session.gesture_accuracy),
    completion: clampPercent(session.completion_rate),
    x: xForIndex(index),
    yAccuracy: yForPercent(session.gesture_accuracy),
    yCompletion: yForPercent(session.completion_rate),
  }))

  const accuracyLine = actualPoints.map((point) => `${point.x},${point.yAccuracy}`).join(" ")
  const completionLine = actualPoints.map((point) => `${point.x},${point.yCompletion}`).join(" ")
  const areaPath = actualPoints.length > 1
    ? `M ${actualPoints[0].x} ${plotBottom} L ${actualPoints.map((p) => `${p.x} ${p.yAccuracy}`).join(" L ")} L ${actualPoints[actualPoints.length - 1].x} ${plotBottom} Z`
    : ""

  const predictedPoint = hasPrediction && prediction && actualPoints.length
    ? {
        label: "ඊළඟ (AI)",
        value: clampPercent(prediction.value),
        x: xForIndex(actualPoints.length),
        y: yForPercent(prediction.value),
        fromX: actualPoints[actualPoints.length - 1].x,
        fromY: actualPoints[actualPoints.length - 1].yAccuracy,
      }
    : null

  const xLabels = [
    ...actualPoints.map((point) => point.label),
    ...(predictedPoint ? [predictedPoint.label] : []),
  ]

  return (
    <section className="my-progress-card my-progress-chart-card" aria-labelledby="my-progress-chart-heading">
      <header className="my-progress-card-header">
        <div>
          <h2 id="my-progress-chart-heading">ඉගෙනුම් ප්‍රගති වක්‍රය</h2>
          <p>සැසි අනුව සංඥා නිවැරදිභාවය, සම්පූර්ණ කිරීම සහ AI අනාවැකිය</p>
        </div>
        <div className="my-progress-chart-legend" aria-label="ප්‍රස්ථාර සටහන">
          <span className="legend-item legend-item--actual">
            <span className="legend-dot" />
            නිවැරදිභාවය
          </span>
          <span className="legend-item legend-item--completion">
            <span className="legend-dot" />
            සම්පූර්ණ කිරීම
          </span>
          <span className="legend-item legend-item--predicted">
            <span className="legend-dot" />
            AI අනාවැකිය
          </span>
        </div>
      </header>

      {actualPoints.length ? (
        <div className="my-progress-chart-body">
          <svg
            className="my-progress-chart-svg"
            viewBox="0 0 620 170"
            preserveAspectRatio="none"
            role="img"
            aria-label="සැසි අනුව ඉගෙනුම් ප්‍රගති ප්‍රස්ථාරය"
          >
            <defs>
              <linearGradient id="my-progress-accuracy-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#2f74f0" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#2f74f0" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 25, 50, 75, 100].map((tick) => {
              const y = yForPercent(tick)
              return (
                <g key={tick}>
                  <line x1={plotLeft} x2={plotRight} y1={y} y2={y} className="my-progress-grid-line" />
                  <text x={plotLeft - 8} y={y + 4} textAnchor="end" className="my-progress-axis-text">
                    {tick}%
                  </text>
                </g>
              )
            })}

            {areaPath && <path d={areaPath} fill="url(#my-progress-accuracy-fill)" />}

            {actualPoints.length > 1 && (
              <>
                <polyline points={completionLine} fill="none" className="my-progress-line-completion" />
                <polyline points={accuracyLine} fill="none" className="my-progress-line-actual" />
              </>
            )}

            {predictedPoint && (
              <line
                x1={predictedPoint.fromX}
                y1={predictedPoint.fromY}
                x2={predictedPoint.x}
                y2={predictedPoint.y}
                className="my-progress-line-predicted"
              />
            )}

            {actualPoints.map((point) => (
              <g key={point.label}>
                <circle cx={point.x} cy={point.yCompletion} r="3.6" className="my-progress-dot-completion">
                  <title>{`${point.label} සම්පූර්ණ කිරීම: ${Math.round(point.completion)}%`}</title>
                </circle>
                <circle cx={point.x} cy={point.yAccuracy} r="4.6" className="my-progress-dot-actual">
                  <title>{`${point.label} නිවැරදිභාවය: ${Math.round(point.accuracy)}%`}</title>
                </circle>
                <text x={point.x} y={Math.max(12, point.yAccuracy - 9)} textAnchor="middle" className="my-progress-point-label">
                  {Math.round(point.accuracy)}%
                </text>
              </g>
            ))}

            {predictedPoint && (
              <g>
                <circle cx={predictedPoint.x} cy={predictedPoint.y} r="5.3" className="my-progress-dot-predicted">
                  <title>{`AI අනාවැකිය: ${predictedPoint.value.toFixed(1)}%`}</title>
                </circle>
                <text
                  x={predictedPoint.x}
                  y={Math.max(12, predictedPoint.y - 10)}
                  textAnchor="middle"
                  className="my-progress-point-label my-progress-point-label--predicted"
                >
                  {predictedPoint.value.toFixed(1)}%
                </text>
              </g>
            )}
          </svg>

          <div
            className="my-progress-chart-xaxis"
            style={{ gridTemplateColumns: `repeat(${xLabels.length}, minmax(0, 1fr))` }}
          >
            {xLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="my-progress-empty-state" role="status">
          <p>
            {loadState === "error"
              ? "විශ්ලේෂණ API දත්ත ලබාගැනීමට නොහැකි විය."
              : "ප්‍රගති වක්‍රය පෙන්වීමට පුහුණු සැසි දත්ත තවම නොමැත."}
          </p>
        </div>
      )}
    </section>
  )
}

export default function MyProgressView({
  student,
  dashboard = null,
  loadState = "ready",
  letterProgress = [],
  onRetry,
}: MyProgressViewProps) {
  const sessions = dashboard?.sessions ?? []
  const prediction = dashboard?.prediction ?? null
  const hasSessions = sessions.length > 0

  const completedCount = sessions.filter((session) => session.completion_rate >= 100).length
  const avgAccuracy = hasSessions ? Math.round(average(sessions.map((session) => session.gesture_accuracy))) : null
  const avgAttention = hasSessions ? Math.round(average(sessions.map((session) => session.attention_score))) : null
  const completedPercent = hasSessions ? Math.round((completedCount / sessions.length) * 100) : null

  const summaryCards: SummaryCardItem[] = [
    {
      id: "completed",
      tone: "green",
      title: "සම්පූර්ණ කළ පාඩම්",
      subtitle: "Completed Lessons",
      value: hasSessions ? `${completedCount}/${sessions.length}` : "—",
      progress: completedPercent,
    },
    {
      id: "accuracy",
      tone: "blue",
      title: "සංඥා නිවැරදිභාවය",
      subtitle: "Gesture Accuracy",
      value: avgAccuracy !== null ? `${avgAccuracy}%` : "—",
      progress: avgAccuracy,
    },
    {
      id: "attention",
      tone: "yellow",
      title: "අවධානය (Eye-Gaze)",
      subtitle: "Eye-Gaze Attention",
      value: avgAttention !== null ? `${avgAttention}%` : "—",
      progress: avgAttention,
    },
    {
      id: "sessions",
      tone: "purple",
      title: "පුහුණු සැසි",
      subtitle: "Practice Sessions",
      value: hasSessions ? String(sessions.length) : "—",
      progress: hasSessions ? clampPercent(sessions.length * 10) : null,
    },
  ]

  const recentSessions = [...sessions].slice(-5).reverse()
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

      <section className="my-progress-summary-grid" aria-label="ඉගෙනුම් සාරාංශය">
        {summaryCards.map((card) => (
          <article className={`my-progress-summary-card my-progress-summary-card--${card.tone}`} key={card.id}>
            <div className="my-progress-summary-top">
              <span className="my-progress-summary-icon">
                <SummaryIcon id={card.id} />
              </span>
              <div className="my-progress-summary-text">
                <h2>{card.title}</h2>
                <span>{card.subtitle}</span>
              </div>
              <strong className="my-progress-summary-value">{card.value}</strong>
            </div>
            <div
              className="my-progress-summary-bar"
              role="progressbar"
              aria-label={card.title}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={card.progress ?? 0}
            >
              <span style={{ width: `${card.progress ?? 0}%` }} />
            </div>
          </article>
        ))}
      </section>

      <div className="my-progress-middle-row">
        <ProgressCurveChart sessions={sessions} prediction={prediction} loadState={loadState} />

        <aside className="my-progress-card my-progress-ai-card" aria-labelledby="my-progress-ai-heading">
          <header className="my-progress-card-header">
            <div>
              <h2 id="my-progress-ai-heading">AI ඉගෙනුම් විශ්ලේෂණය</h2>
              <p>{prediction ? `${prediction.modelName} · සැසි ${prediction.sourceSessionNumber} අනුව` : "ML අනාවැකි පුවරුව"}</p>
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

      <div className="my-progress-bottom-row">
        <section className="my-progress-card my-progress-table-card" aria-labelledby="my-progress-letters-heading">
          <header className="my-progress-card-header">
            <div>
              <h2 id="my-progress-letters-heading">අකුරු අනුව දක්ෂතාව</h2>
              <p>සිංහල හෝඩියේ අකුරු අනුව පුහුණු ප්‍රගතිය</p>
            </div>
          </header>

          <div className="my-progress-table-wrap">
            <table className="my-progress-table">
              <thead>
                <tr>
                  <th scope="col">සිංහල අකුර</th>
                  <th scope="col">නිවැරදිභාවය</th>
                  <th scope="col">ප්‍රගතිය</th>
                  <th scope="col">තත්ත්වය</th>
                </tr>
              </thead>
              <tbody>
                {letterProgress.length ? (
                  letterProgress.map((item) => (
                    <tr key={item.letter}>
                      <td><span className="my-progress-letter-badge">{item.letter}</span></td>
                      <td><strong>{Math.round(item.accuracy)}%</strong></td>
                      <td>
                        <div className="my-progress-inline-bar">
                          <span
                            className={item.status === "completed" ? "is-complete" : "is-practice"}
                            style={{ width: `${clampPercent(item.progress)}%` }}
                          />
                        </div>
                      </td>
                      <td>
                        <span className={`my-progress-status-pill ${item.status === "completed" ? "is-complete" : "is-practice"}`}>
                          {item.status === "completed" ? "සම්පූර්ණයි" : "තව පුහුණු වෙමු"}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="my-progress-empty-row">
                    <td colSpan={4}>
                      <div className="my-progress-table-empty" role="status">
                        <strong>අකුරු අනුව ප්‍රගති දත්ත තවම නොමැත</strong>
                        <span>සැබෑ අකුරු මට්ටමේ පුහුණු දත්ත API මඟින් ලැබුණු පසු මෙහි පෙන්වනු ඇත.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="my-progress-card my-progress-table-card" aria-labelledby="my-progress-sessions-heading">
          <header className="my-progress-card-header">
            <div>
              <h2 id="my-progress-sessions-heading">මෑතකාලීන පුහුණු සැසි</h2>
              <p>වාර්තාගත analytics_sessions දත්ත</p>
            </div>
            {hasSessions && (
              <span className="my-progress-count-pill">මුළු සැසි {sessions.length}</span>
            )}
          </header>

          <div className="my-progress-table-wrap">
            <table className="my-progress-table">
              <thead>
                <tr>
                  <th scope="col">දිනය</th>
                  <th scope="col">සිංහල අකුර</th>
                  <th scope="col">නිවැරදිභාවය</th>
                  <th scope="col">පුහුණු කාලය</th>
                </tr>
              </thead>
              <tbody>
                {recentSessions.length ? (
                  recentSessions.map((session) => (
                    <tr key={session.id}>
                      <td>{formatSessionDate(session.recorded_at, session.session_number)}</td>
                      <td className="my-progress-muted-cell">—</td>
                      <td><strong>{Math.round(session.gesture_accuracy)}%</strong></td>
                      <td className="my-progress-muted-cell">—</td>
                    </tr>
                  ))
                ) : (
                  <tr className="my-progress-empty-row">
                    <td colSpan={4}>
                      <div className="my-progress-table-empty" role="status">
                        <strong>පුහුණු සැසි වාර්තා තවම නොමැත</strong>
                        <span>පවතින analytics API දත්ත ලැබුණු විට මෙහි පෙන්වනු ඇත.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
