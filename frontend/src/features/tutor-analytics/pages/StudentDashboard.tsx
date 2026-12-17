import { useEffect, useRef, useState } from "react"
import SiteNavbar from "../../../components/navigation/SiteNavbar"
import MyProgressView from "./MyProgressView"
import GamesActivitiesView from "./GamesActivitiesView"
import {
  consumePendingNavigationTransition,
  useNavigationLoading,
  useScrollLock,
  type StartNavigationLoadingOptions,
} from "../navigationLoading"
import { fetchStudentDashboard, type StudentDashboardResponse } from "../studentAnalyticsApi"
import {
  getDemoStudentById,
  type StudentDemoProfile,
  type StudentLearningSession,
  type StudentRecommendation,
} from "../studentDemoData"
import signAUrl from "../Videos/Sign අ .mp4"
import signAImage from "../Images/Sign අ .png"
import eyeGazeBannerImage from "../Images/Banner.png"
import aiPredictionIcon from "../Images/AI Icon.png"
import aiRobotImage from "../Images/AI robot 1.png"
import studentDashboardImage from "../Images/StudentDashboard.png"
import "./StudentDashboard.css"

export type SidebarIconName =
  | "home"
  | "lessons"
  | "my-lessons"
  | "progress"
  | "games"
  | "settings"

const sidebarItems: { id: SidebarIconName; label: string; icon: SidebarIconName }[] = [
  { id: "home", label: "\u0db8\u0dd4\u0dbd\u0dca \u0db4\u0dd2\u0da7\u0dd4\u0dc0", icon: "home" },
  { id: "my-lessons", label: "\u0db8\u0d9c\u0dda \u0db4\u0dcf\u0da9\u0db8", icon: "my-lessons" },
  { id: "lessons", label: "\u0db4\u0dcf\u0da9\u0db8\u0dca \u0d89\u0d9c\u0dd9\u0db1\u0dd4\u0db8", icon: "lessons" },
  { id: "progress", label: "\u0db8\u0d9c\u0dda \u0db4\u0dca\u200d\u0dbb\u0d9c\u0dad\u0dd2\u0dba", icon: "progress" },
  { id: "games", label: "\u0d9a\u0dca\u200d\u0dbb\u0dd3\u0da9\u0dcf \u0dc4\u0dcf \u0d9a\u0da7\u0dba\u0dd4\u0dad\u0dd4", icon: "games" },
  { id: "settings", label: "\u0dc3\u0dd0\u0d9a\u0dc3\u0dd4\u0db8\u0dca", icon: "settings" }
]

type SummaryCardIconName = "target" | "eye" | "book" | "chart"

type SummaryCard = {
  id: string
  title: string
  subtitle: string
  description: string
  value: string
  progress: number
  color: string
  icon: SummaryCardIconName
}

type PracticeActivity = {
  id: string
  title: string
  description: string
  artwork: LessonArtworkKind
  lesson?: RecentLesson
}

const summaryCardDefinitions: Omit<SummaryCard, "value" | "progress">[] = [
  { id: "accuracy", title: "සංඥා නිවැරදිභාවය", subtitle: "Gesture accuracy", description: "පුහුණුවේදී නිවැරදිව කළ සංඥා ප්‍රතිශතය.", color: "#20C96B", icon: "target" },
  { id: "attention", title: "අවධානය", subtitle: "Eye-Gaze attention", description: "සැසියේදී පාඩමට යොමු වූ අවධානයේ දර්ශකය.", color: "#397BFF", icon: "eye" },
  { id: "completed-lessons", title: "සම්පූර්ණ කළ පාඩම්", subtitle: "Completed lessons", description: "සම්පූර්ණ කළ වාර්තාගත පාඩම් ගණන.", color: "#FFB800", icon: "book" },
  { id: "overall-progress", title: "පාඩම් ප්‍රගතිය", subtitle: "Session completion", description: "වාර්තාගත පාඩම්වල සාමාන්‍ය සම්පූර්ණ කිරීම.", color: "#A64DFF", icon: "chart" },
]

function SummaryCardIcon({ icon }: { icon: SummaryCardIconName }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icon === "target" && (
        <>
          <circle cx="10" cy="14" r="7" />
          <circle cx="10" cy="14" r="3" />
          <path d="m10 14 9-9M15 5h4v4" />
        </>
      )}
      {icon === "eye" && (
        <>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
      {icon === "book" && (
        <>
          <path d="M12 6.5C10.4 4.9 8 4 3 4v15c4.8 0 7.3.8 9 2.5 1.7-1.7 4.2-2.5 9-2.5V4c-5 0-7.4.9-9 2.5Z" />
          <path d="M12 6.5v15M6 8h3M15 8h3M6 12h3M15 12h3" />
        </>
      )}
      {icon === "chart" && (
        <>
          <path d="M4 20V11h4v9M10 20V6h4v14M16 20V3h4v17M3 20h18" />
        </>
      )}
    </svg>
  )
}

type LearningProgressKey = "accuracy" | "attention" | "completion"

export type LearningProgressDatum = {
  sessionLabel: string
  accuracy: number
  attention: number
  completion: number
}

type StudentPrediction = StudentDashboardResponse["prediction"]

const learningProgressSeries: { key: LearningProgressKey; label: string; color: string; available: boolean }[] = [
  { key: "accuracy", label: "සංඥා නිවැරදිතාව", color: "#10C98A", available: true },
  { key: "attention", label: "අවධානය (Eye-Gaze)", color: "#3478FF", available: true },
  { key: "completion", label: "සමස්ත ප්‍රගතිය", color: "#8B3DFF", available: true },
]

function chartY(value: number) {
  return 172 - (value / 100) * 164
}

function chartX(index: number, count: number) {
  return ((index + 0.5) * 640) / count
}

function weeklyChartPath(key: LearningProgressKey, data: LearningProgressDatum[]) {
  const points = data.map((datum, index) => ({
    x: chartX(index, data.length),
    y: chartY(datum[key]),
  }))

  if (points.length < 2) {
    return points.length ? `M ${points[0].x} ${points[0].y}` : ""
  }

  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`
    const previous = points[index - 1]
    const beforePrevious = points[index - 2] ?? previous
    const next = points[index + 1] ?? point
    const firstControlX = previous.x + (point.x - beforePrevious.x) / 6
    const firstControlY = previous.y + (point.y - beforePrevious.y) / 6
    const secondControlX = point.x - (next.x - previous.x) / 6
    const secondControlY = point.y - (next.y - previous.y) / 6
    return `${path} C ${firstControlX} ${firstControlY}, ${secondControlX} ${secondControlY}, ${point.x} ${point.y}`
  }, "")
}

function weeklyChartAreaPath(key: LearningProgressKey, data: LearningProgressDatum[]) {
  if (!data.length) return ""
  const line = weeklyChartPath(key, data)
  const firstX = chartX(0, data.length)
  const lastX = chartX(data.length - 1, data.length)
  return `${line} L ${lastX} 172 L ${firstX} 172 Z`
}

export function LearningProgressChart({
  data,
  prediction,
  showAiLearningProgressUnavailable = false,
  onRetry,
}: {
  data: LearningProgressDatum[]
  prediction: StudentPrediction | null
  showAiLearningProgressUnavailable?: boolean
  onRetry?: () => void
}) {
  const chartSeries = showAiLearningProgressUnavailable
    ? learningProgressSeries.map((series) => ({
      ...series,
      label: series.key === "accuracy"
        ? "Gesture Accuracy"
        : series.key === "attention"
          ? "Eye-Gaze Attention"
          : "AI Learning Progress",
      available: series.key !== "completion",
    }))
    : learningProgressSeries
  const axisValues = [100, 75, 50, 25, 0]
  const chartData = data.slice(-5)
  const latestDatum = chartData[chartData.length - 1]
  const latestProgress = latestDatum ? Math.round(latestDatum.completion) : null
  const [activePoint, setActivePoint] = useState<{
    label: string
    value: number
    color: string
    x: number
    y: number
  } | null>(null)

  const endpointLabels = latestDatum
    ? chartSeries
      .filter((series) => series.available)
      .map((series) => ({
        ...series,
        value: latestDatum[series.key],
        y: chartY(latestDatum[series.key]),
      }))
      .sort((left, right) => left.y - right.y)
    : []
  const endpointLabelPositions = endpointLabels.map((point) => point.y)
  endpointLabelPositions.forEach((position, index) => {
    endpointLabelPositions[index] = Math.max(14, position, (endpointLabelPositions[index - 1] ?? -8) + 22)
  })
  for (let index = endpointLabelPositions.length - 2; index >= 0; index -= 1) {
    endpointLabelPositions[index] = Math.min(endpointLabelPositions[index], endpointLabelPositions[index + 1] - 22)
  }

  return (
    <section className="learning-progress-card" aria-labelledby="learning-progress-title">
      <header className="learning-progress-header">
        <div className="learning-progress-heading-row">
          <div className="learning-progress-heading">
            <span className="learning-progress-heading-icon">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 19V5m0 14h16" />
                <path d="m7 15 4-4 3 2 5-6" />
                <circle cx="7" cy="15" r="1" />
                <circle cx="11" cy="11" r="1" />
                <circle cx="14" cy="13" r="1" />
                <circle cx="19" cy="7" r="1" />
              </svg>
            </span>
            <span className="learning-progress-heading-copy">
              <h2 id="learning-progress-title">{"\u0db4\u0dc3\u0dd4\u0d9c\u0dd2\u0dba\u0020\u0d89\u0d9c\u0dd9\u0db1\u0dd4\u0db8\u0dca\u0020\u0db4\u0dca\u200d\u0dbb\u0d9c\u0dad\u0dd2\u0dba"}</h2>
              <span>Learning Progress Overview</span>
            </span>
          </div>
          <div className="learning-progress-indicator" aria-label="ප්‍රගති දර්ශකය">
            <span>ප්‍රගති දර්ශකය</span>
            <strong>{latestProgress === null ? "—" : `${latestProgress}%`}</strong>
          </div>
        </div>
        <div className="learning-progress-legend" aria-label="Chart legend">
          {chartSeries.map((series) => (
            <span className={`learning-progress-legend-item learning-progress-legend-item--${series.key}`} key={series.key}>
              <span
                className={"learning-progress-legend-swatch" + (series.available ? "" : " learning-progress-legend-swatch--unavailable")}
                style={{ backgroundColor: series.available ? series.color : "transparent" }}
              />
              {series.label}
              {!series.available && <span className="learning-progress-unavailable-label">· unavailable</span>}
            </span>
          ))}
        </div>
      </header>

      {chartData.length ? (
      <div className="learning-progress-plot" role="group" aria-label={"Learning progress across " + chartData.length + " sessions"}>
        <div className="learning-progress-y-axis" aria-hidden="true">
          {axisValues.map((value) => <span key={value}>{value}%</span>)}
        </div>
        <div className="learning-progress-plot-area">
          <svg viewBox="0 0 760 180" preserveAspectRatio="none" role="group" aria-label="Learning progress data points">
            <defs>
              {chartSeries.map((series) => (
                <linearGradient id={`learning-progress-fill-${series.key}`} key={series.key} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={series.color} stopOpacity="0.16" />
                  <stop offset="100%" stopColor={series.color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>
            {axisValues.map((value) => (
              <line
                key={value}
                x1="0"
                x2="640"
                y1={chartY(value)}
                y2={chartY(value)}
                className="learning-progress-grid-line"
              />
            ))}
            {chartSeries.filter((series) => series.available).map((series) => (
              <path
                key={`${series.key}-area`}
                d={weeklyChartAreaPath(series.key, chartData)}
                fill={`url(#learning-progress-fill-${series.key})`}
                className="learning-progress-series-area"
              />
            ))}
            {chartSeries.filter((series) => series.available).map((series) => (
              <g key={series.key}>
                <path
                  d={weeklyChartPath(series.key, chartData)}
                  fill="none"
                  stroke={series.color}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="learning-progress-series-line"
                />
                {chartData.map((datum, index) => (
                  <circle
                    key={series.key + "-point-" + index}
                    cx={chartX(index, chartData.length)}
                    cy={chartY(datum[series.key])}
                    r="5"
                    fill="#ffffff"
                    stroke={series.color}
                    strokeWidth="3"
                    className="learning-progress-series-point"
                    tabIndex={0}
                    role="img"
                    aria-label={`${series.label}: ${Math.round(datum[series.key])}% · ${datum.sessionLabel}`}
                    onMouseEnter={() => setActivePoint({
                      label: `${series.label} · ${datum.sessionLabel}`,
                      value: datum[series.key],
                      color: series.color,
                      x: chartX(index, chartData.length),
                      y: chartY(datum[series.key]),
                    })}
                    onMouseLeave={() => setActivePoint(null)}
                    onFocus={() => setActivePoint({
                      label: `${series.label} · ${datum.sessionLabel}`,
                      value: datum[series.key],
                      color: series.color,
                      x: chartX(index, chartData.length),
                      y: chartY(datum[series.key]),
                    })}
                    onBlur={() => setActivePoint(null)}
                  >
                    <title>{series.label}: {Math.round(datum[series.key])}% · {datum.sessionLabel}</title>
                  </circle>
                ))}
              </g>
            ))}
            {endpointLabels.map((point, index) => (
              <g key={`${point.key}-endpoint`} className="learning-progress-endpoint">
                <path
                  d={`M ${chartX(chartData.length - 1, chartData.length) + 8} ${point.y} L 650 ${endpointLabelPositions[index]}`}
                  stroke={point.color}
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
                <rect
                  x="652"
                  y={endpointLabelPositions[index] - 10}
                  width="52"
                  height="20"
                  rx="10"
                  fill="#ffffff"
                  stroke={point.color}
                  strokeOpacity="0.32"
                />
                <text x="678" y={endpointLabelPositions[index] + 4} fill={point.color} textAnchor="middle">
                  {Math.round(point.value)}%
                </text>
              </g>
            ))}
          </svg>
          {activePoint && (
            <div
              className="learning-progress-tooltip"
              role="status"
              style={{
                left: `${(activePoint.x / 760) * 100}%`,
                top: `${Math.max(22, (activePoint.y / 180) * 100)}%`,
                borderColor: activePoint.color,
              }}
            >
              <span>{activePoint.label}</span>
              <strong style={{ color: activePoint.color }}>{Math.round(activePoint.value)}%</strong>
            </div>
          )}
        </div>
        <div className="learning-progress-x-axis" aria-hidden="true" style={{ gridTemplateColumns: "repeat(" + chartData.length + ", minmax(0, 1fr))" }}>
          {chartData.map((datum) => <span key={datum.sessionLabel}>{datum.sessionLabel}</span>)}
        </div>
      </div>
      ) : (
        onRetry ? (
          <div className="learning-progress-empty" aria-live="polite">
            <p>ප්‍රගති ප්‍රස්ථාරය පෙන්වීමට සැසි දත්ත තවම නැත.</p>
            <button className="learning-progress-retry" type="button" onClick={onRetry}>
              {"\u0db1\u0dd0\u0dc0\u0dad\u0020\u0d8b\u0dad\u0dca\u0dc3\u0dcf\u0dc4\u0020\u0d9a\u0dbb\u0db1\u0dca\u0db1"}
            </button>
          </div>
        ) : (
          <p className="learning-progress-empty">ප්‍රගති ප්‍රස්ථාරය පෙන්වීමට සැසි දත්ත තවම නැත.</p>
        )
      )}
      <div className="learning-progress-prediction" role="note">
        <span className="learning-progress-prediction-icon" aria-hidden="true">
          <img src={aiPredictionIcon} alt="" />
        </span>
        <div className="learning-progress-prediction-copy">
          <div className="learning-progress-prediction-title">
            <strong>ඊළඟ සැසිය සඳහා ML අනාවැකිය</strong>
            <span className="learning-progress-prediction-model">
              {prediction ? prediction.modelName : "දත්ත ලබාගත නොහැක"}
            </span>
          </div>
        </div>
        <div className="learning-progress-prediction-result">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="12" cy="12" r="1.4" />
            <path d="m15.5 8.5 5-5m-3.5 0h3.5V7" />
          </svg>
          <strong className="learning-progress-prediction-value">
            <span className="learning-progress-prediction-value-text">
              {prediction ? `${prediction.value.toFixed(1)}%` : "—"}
            </span>
          </strong>
        </div>
      </div>
    </section>
  )
}

type EyeGazeIconName = "eye" | "target" | "eye-off" | "clock" | "zap" | "arrow"
type EyeGazeMetricTone = "green" | "pink" | "blue"

type EyeGazeMetric = {
  label: string
  value: string
  icon: Exclude<EyeGazeIconName, "eye" | "smile" | "arrow">
  tone: EyeGazeMetricTone
}

const eyeGazeMetricDefinitions: Omit<EyeGazeMetric, "value">[] = [
  { label: "කාර්යයේ නිරත වීම", icon: "target", tone: "green" },
  { label: "වෙනතකට බැලීම්", icon: "eye-off", tone: "pink" },
  { label: "බැලීමේ කාලය", icon: "clock", tone: "blue" },
  { label: "ප්‍රතිචාර කාලය", icon: "zap", tone: "blue" },
]

function EyeGazeIcon({ name }: { name: EyeGazeIconName }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "eye" && (
        <>
          <path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
      {name === "target" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="m9.5 12 1.7 1.7 4-4.2" />
        </>
      )}
      {name === "eye-off" && (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 9 4.3 10 7-.4 1.2-1.2 2.4-2.4 3.4M6.6 6.6C4.4 8 2.8 10.1 2 12c.9 2.7 4.2 7 10 7 1 0 2-.2 2.8-.5" />
        </>
      )}
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </>
      )}
      {name === "zap" && <path d="M13 2 4 14h7l-1 8 10-13h-7l0-7Z" />}
      {name === "arrow" && <path d="M5 12h14m-6-6 6 6-6 6" />}
    </svg>
  )
}

type EyeGazeDashboardMetrics = {
  attentionScore: number
  onTaskRatio: number
  lookingAwayCount: number
  gazeDurationSeconds: number | null
  responseTimeSeconds: number
}

function EyeGazeAnalytics({ metrics }: { metrics: EyeGazeDashboardMetrics }) {
  const [showDetails, setShowDetails] = useState(false)
  const circumference = 2 * Math.PI * 48
  const attentionProgress = Math.round(metrics.attentionScore)
  const metricValues = [
    Math.round(metrics.onTaskRatio) + "%",
    Math.round(metrics.lookingAwayCount) + " \u0dc0\u0dcf\u0dbb",
    (metrics.gazeDurationSeconds === null ? "ලබාගත නොහැක" : metrics.gazeDurationSeconds.toFixed(1) + " තත්පර"),
    metrics.responseTimeSeconds.toFixed(1) + " තත්පර",
  ]
  const eyeGazeMetrics = eyeGazeMetricDefinitions.map((metric, index) => ({
    ...metric,
    value: metricValues[index],
  }))

  return (
    <section className="eye-gaze-analytics" id="eye-gaze-analytics" aria-labelledby="eye-gaze-title">
      <header className="eye-gaze-header">
        <div className="eye-gaze-title-group">
          <span className="eye-gaze-header-icon">
            <EyeGazeIcon name="eye" />
          </span>
          <div className="eye-gaze-heading-copy">
            <h2 id="eye-gaze-title">අවධානයේ තත්ත්වය</h2>
            <span>(Eye Gaze Analytics)</span>
          </div>
        </div>
        <button
          className="eye-gaze-details-button"
          type="button"
          aria-expanded={showDetails}
          aria-controls="eye-gaze-explanation"
          onClick={() => setShowDetails((visible) => !visible)}
        >
          <span>{showDetails ? "විස්තර සඟවන්න" : "සවිස්තර බලන්න"}</span>
          <EyeGazeIcon name="arrow" />
        </button>
      </header>

      {showDetails && (
        <p className="eye-gaze-explanation" id="eye-gaze-explanation">
          මෙම මිනුම් පාඩම් සැසියේදී සටහන් වූ නිරතවීම පෙන්වයි. ඒවා වෛද්‍ය හෝ මානසික සෞඛ්‍ය නිර්ණයක් නොවේ.
        </p>
      )}
      <div className="eye-gaze-content">
        <div className="eye-gaze-overview">
          <div
            className="eye-gaze-ring"
            role="progressbar"
            aria-label="Eye gaze attention"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={attentionProgress}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="eye-gaze-ring-track" cx="60" cy="60" r="48" />
              <circle
                className="eye-gaze-ring-progress"
                cx="60"
                cy="60"
                r="48"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - attentionProgress / 100)}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div className="eye-gaze-ring-copy">
              <strong>{attentionProgress}%</strong>
              <span>අවධානය</span>
            </div>
          </div>
        </div>

        <div className="eye-gaze-metrics" aria-label="Eye gaze analytics metrics">
          {eyeGazeMetrics.map((metric) => (
            <article className="eye-gaze-metric-card" key={metric.label}>
              <span className={`eye-gaze-metric-icon eye-gaze-metric-icon--${metric.tone}`}>
                <EyeGazeIcon name={metric.icon} />
              </span>
              <span className="eye-gaze-metric-copy">
                <span className="eye-gaze-metric-label">{metric.label}</span>
                <strong className="eye-gaze-metric-value">{metric.value}</strong>
              </span>
            </article>
          ))}
        </div>
      </div>
      <div className="eye-gaze-banner">
        <img src={eyeGazeBannerImage} alt="" />
      </div>
    </section>
  )
}

type ActivitySectionIconName = "clock" | "star" | "arrow"
type LessonArtworkKind = "single-hand" | "paired-hands" | "dog" | "apple"

type RecentLesson = {
  id: string
  title: string
  completedAt: string
  completion: string
  artwork: LessonArtworkKind
  attemptCount: number
  mistakeRate: number
}

function ActivitySectionIcon({ name }: { name: ActivitySectionIconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </>
      )}
      {name === "star" && <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.2-.9L12 2.8Z" fill="currentColor" />}
      {name === "arrow" && <path d="M5 12h14m-6-6 6 6-6 6" />}
    </svg>
  )
}

function LessonIllustration({ kind }: { kind: LessonArtworkKind }) {
  const handShape = "M34 94 28 78c-2-6 0-11 4-12 4-1 7 2 9 7l-1-28c0-5 3-8 7-7 4 0 6 3 6 8l1-18c0-5 3-8 7-7 5 1 6 4 5 9l-1 19 4-15c1-5 5-7 9-5 4 2 4 5 2 10l-5 15 7-9c3-4 7-4 10-1 3 3 2 6 0 10l-8 15c-5 9-12 14-23 15l-17 1c-5 0-9-2-10-6Z"

  return (
    <svg className="lesson-illustration-svg" viewBox="0 0 160 110" aria-hidden="true">
      <ellipse cx="80" cy="98" rx="48" ry="7" fill="rgba(35, 77, 126, 0.1)" />
      {(kind === "single-hand" || kind === "paired-hands") && (
        <>
          {kind === "single-hand" ? (
            <g transform="translate(22 1)">
              <path d={handShape} fill="#ffc99f" stroke="#df956a" strokeWidth="2" strokeLinejoin="round" />
              <path d="M37 83c12 6 27 6 41 0l5 10c-14 8-31 9-43 1Z" fill="#4f8df7" />
            </g>
          ) : (
            <>
              <g transform="translate(-10 12) scale(.82)">
                <path d={handShape} fill="#ffc99f" stroke="#df956a" strokeWidth="2" strokeLinejoin="round" />
                <path d="M37 83c12 6 27 6 41 0l5 10c-14 8-31 9-43 1Z" fill="#4f8df7" />
              </g>
              <g transform="translate(160 0) scale(-1 1) translate(-10 12) scale(.82)">
                <path d={handShape} fill="#ffd6a8" stroke="#df956a" strokeWidth="2" strokeLinejoin="round" />
                <path d="M37 83c12 6 27 6 41 0l5 10c-14 8-31 9-43 1Z" fill="#ffb84d" />
              </g>
            </>
          )}
          <path d="m22 30 3 5 5 1-5 2-2 5-2-5-5-2 5-1 1-5ZM132 24l2 4 4 1-4 2-1 4-2-4-4-2 4-1 1-4Z" fill="#ffd34e" />
        </>
      )}
      {kind === "dog" && (
        <>
          <path d="M48 43 39 31c-5-8 2-14 10-9l13 10M112 43l9-12c5-8-2-14-10-9L98 32" fill="#a95e42" stroke="#8c4935" strokeWidth="3" strokeLinejoin="round" />
          <path d="M49 44c0-17 14-27 31-27s31 10 31 27v20c0 19-13 30-31 30S49 83 49 64Z" fill="#d99460" stroke="#b56d47" strokeWidth="3" />
          <ellipse cx="80" cy="67" rx="20" ry="15" fill="#ffe4c5" />
          <circle cx="68" cy="52" r="3" fill="#352a2b" />
          <circle cx="92" cy="52" r="3" fill="#352a2b" />
          <ellipse cx="80" cy="63" rx="5" ry="4" fill="#352a2b" />
          <path d="M80 67v5m0 0c-4 5-9 4-12 1m12-1c4 5 9 4 12 1" fill="none" stroke="#74433b" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M61 88c10 6 28 6 38 0" fill="none" stroke="#4d9ee8" strokeWidth="7" strokeLinecap="round" />
          <circle cx="105" cy="88" r="4" fill="#ffd34e" />
        </>
      )}
      {kind === "apple" && (
        <>
          <path d="M80 37c-19-16-43-3-40 21 3 23 18 39 39 34 21 5 36-11 39-34 3-24-21-37-38-21Z" fill="#fa6473" stroke="#df475b" strokeWidth="3" />
          <path d="M80 38c-1-10 2-17 8-22" fill="none" stroke="#80513b" strokeWidth="5" strokeLinecap="round" />
          <path d="M86 23c13-12 25-5 24 5-11 5-20 4-24-5Z" fill="#59c889" stroke="#3eaa70" strokeWidth="2" />
          <path d="M60 55c-2 10 2 20 8 25" fill="none" stroke="#ffb1a9" strokeWidth="4" strokeLinecap="round" />
          <circle cx="48" cy="36" r="4" fill="#ffd34e" />
          <path d="m114 66 3 4 5 1-5 2-2 5-2-5-5-2 5-1 1-4Z" fill="#ffd34e" />
        </>
      )}
    </svg>
  )
}

function RecentLearningActivity({
  lessons,
  onSelectLesson,
}: {
  lessons: RecentLesson[]
  onSelectLesson: (lesson: RecentLesson) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const visibleLessons = showAll ? lessons : lessons.slice(0, 4)

  return (
    <section className="recent-learning-section" id="recent-learning" aria-labelledby="recent-learning-title">
      <header className="bottom-section-header">
        <div className="bottom-section-heading">
          <span className="recent-learning-heading-icon"><ActivitySectionIcon name="clock" /></span>
          <h2 id="recent-learning-title">මෑතකදී ඉගෙනුම් පාඩම්</h2>
        </div>
        <button
          className="recent-learning-all-button"
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((visible) => !visible)}
        >
          <span>{showAll ? "අඩුවෙන් බලන්න" : "සියල්ල බලන්න"}</span>
          <ActivitySectionIcon name="arrow" />
        </button>
      </header>

      <div className="recent-lesson-grid">
        {visibleLessons.map((lesson) => (
          <button
            className="recent-lesson-card"
            key={lesson.id}
            type="button"
            aria-label={lesson.title + " · පාඩම් විස්තර බලන්න"}
            onClick={() => onSelectLesson(lesson)}
          >
            <div className={`recent-lesson-artwork recent-lesson-artwork--${lesson.artwork}`}>
              <LessonIllustration kind={lesson.artwork} />
            </div>
            <div className="recent-lesson-copy">
              <h3>{lesson.title}</h3>
              <div className="recent-lesson-meta">
                <time dateTime={lesson.completedAt}>{lesson.completedAt}</time>
                <span className="recent-lesson-completion">{lesson.completion}</span>
              </div>
              <p className="recent-lesson-attempts">
                {lesson.attemptCount} {"\u0d89\u0dad\u0dca\u0dc3\u0dcf\u0dc4"} · {lesson.mistakeRate}% {"\u0daf\u0ddd\u0dc2"}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

function RecommendedLearningActivity({
  recommendation,
  onStart,
}: {
  recommendation: StudentRecommendation | null
  onStart: () => void
}) {
  return (
    <aside className="recommended-lesson-section" id="recommended-lesson" aria-labelledby="recommended-lesson-title">
      <header className="recommended-lesson-header">
        <span className="recommended-lesson-star"><ActivitySectionIcon name="star" /></span>
        <h2 id="recommended-lesson-title">ඔයාට ගැළපෙන පාඩම්</h2>
      </header>
      {recommendation ? (
        <>
          <p className="recommendation-source-note">වාර්තාගත නිවැරදිභාවය අනුව නීති-පාදක නිර්දේශයක් · AI මඟින් ජනනය කළ එකක් නොවේ.</p>
          <div className="recommended-lesson-panel">
            <div className="recommended-lesson-artwork">
              <LessonIllustration kind="paired-hands" />
            </div>
            <div className="recommended-lesson-copy">
              <h3>{recommendation.title}</h3>
              <p>{recommendation.description}</p>
            </div>
          </div>
          <button className="recommended-lesson-button" type="button" onClick={onStart}>
            <span>පාඩම ආරම්භ කරන්න</span>
            <ActivitySectionIcon name="arrow" />
          </button>
        </>
      ) : (
        <p className="recommendation-source-note">නිර්දේශයක් ලබාදීමට තවත් වාර්තාගත ඉගෙනුම් සැසි අවශ්‍යයි.</p>
      )}
    </aside>
  )
}

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true",
} as const

function SidebarIcon({ name }: { name: SidebarIconName }) {
  switch (name) {
    case "home":
      return (
        <svg {...iconProps}>
          <path d="m3 10 9-7 9 7" />
          <path d="M5.5 9.5V21h13V9.5" />
          <path d="M9 21v-7h6v7" />
        </svg>
      )
    case "lessons":
      return (
        <svg {...iconProps}>
          <path d="M12 7v14" />
          <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H12v18H5.5A2.5 2.5 0 0 1 3 18.5z" />
          <path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H12v18h6.5a2.5 2.5 0 0 0 2.5-2.5z" />
        </svg>
      )
    case "my-lessons":
      return (
        <svg {...iconProps}>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 8h6M9 12h3" />
          <path d="m13 16 2 2 4-4" />
        </svg>
      )
    case "progress":
      return (
        <svg {...iconProps}>
          <path d="M4 19V5M4 19h17" />
          <path d="m7 15 4-4 3 2 5-6" />
          <path d="M15 7h4v4" />
        </svg>
      )
    case "games":
      return (
        <svg {...iconProps}>
          <path d="M7 8h10a4 4 0 0 1 3.8 5.2l-1.2 4a2.5 2.5 0 0 1-4.1 1.1L13 16h-2l-2.5 2.3a2.5 2.5 0 0 1-4.1-1.1l-1.2-4A4 4 0 0 1 7 8z" />
          <path d="M7 11v4M5 13h4M16.5 12h.01M18.5 14h.01" />
        </svg>
      )
    case "settings":
      return (
        <svg {...iconProps}>
          <circle cx="12" cy="12" r="3" />
          <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a7.8 7.8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a7.8 7.8 0 0 1-1.6-.9l-1.7.6-1.4-2.4 1.4-1.1a7.2 7.2 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.6a7.8 7.8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a7.8 7.8 0 0 1 1.6.9l1.7-.6 1.4 2.4-1.4 1.1a7.2 7.2 0 0 1-.1 1.8z" />
        </svg>
      )
    default:
      return null
  }
}


function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
}

function mergeApiDashboard(
  localStudent: StudentDemoProfile,
  dashboard: StudentDashboardResponse,
): StudentDemoProfile {
  const sessions: StudentLearningSession[] = dashboard.sessions.map((record) => {
    const localSession = localStudent.sessions.find((item) =>
      item.id.endsWith("-session-" + record.session_number),
    )
    if (!localSession) {
      throw new Error("Dashboard enrichment is missing a local demo lesson.")
    }
    return {
      ...localSession,
      id: record.id,
      date: record.recorded_at ? record.recorded_at.slice(0, 10) : localSession.date,
      completed: record.completion_rate >= 100,
      completionRate: record.completion_rate,
      gestureAccuracy: record.gesture_accuracy,
      learningProgress: record.completion_rate,
      attentionScore: record.attention_score,
      responseTimeSeconds: record.response_time,
      gazeDurationSeconds: null,
      lookingAwayCount: record.looking_away_count,
      onTaskRatio: record.on_task_ratio * 100,
      attemptCount: record.attempt_count,
      mistakeRate: record.mistake_rate * 100,
      accuracyChange: record.accuracy_change,
      attentionChange: record.attention_change,
      responseTimeChange: record.response_time_change,
      accuracyRolling3: record.accuracy_rolling_3,
      attentionRolling3: record.attention_rolling_3,
      responseTimeRolling3: record.response_time_rolling_3,
    }
  })

  return {
    ...localStudent,
    studentId: dashboard.student.studentCode,
    email: dashboard.student.email ?? localStudent.email,
    displayName: dashboard.student.fullName,
    grade: dashboard.student.grade ?? localStudent.grade,
    sessions,
  }
}

function buildStudentSummaryCards(student: StudentDemoProfile): SummaryCard[] {
  const sessions = student.sessions
  const completedCount = sessions.filter((session) => session.completed).length
  const averageAccuracy = average(sessions.map((session) => session.gestureAccuracy))
  const averageAttention = average(sessions.map((session) => session.attentionScore))
  const averageProgress = average(sessions.map((session) => session.learningProgress))

  return summaryCardDefinitions.map((card) => {
    if (card.id === "accuracy") {
      return { ...card, value: Math.round(averageAccuracy) + "%", progress: Math.round(averageAccuracy) }
    }
    if (card.id === "attention") {
      return { ...card, value: Math.round(averageAttention) + "%", progress: Math.round(averageAttention) }
    }
    if (card.id === "completed-lessons") {
      const progress = sessions.length ? Math.round((completedCount / sessions.length) * 100) : 0
      return { ...card, value: completedCount + "/" + sessions.length, progress }
    }
    return { ...card, value: Math.round(averageProgress) + "%", progress: Math.round(averageProgress) }
  })
}

function buildLearningProgressData(student: StudentDemoProfile): LearningProgressDatum[] {
  return student.sessions.map((session, index) => ({
    sessionLabel: "සැසි " + (index + 1),
    accuracy: session.gestureAccuracy,
    attention: session.attentionScore,
    completion: session.learningProgress,
  }))
}

function buildEyeGazeMetrics(student: StudentDemoProfile): EyeGazeDashboardMetrics {
  const sessions = student.sessions
  const availableGazeDurations = sessions
    .map((session) => session.gazeDurationSeconds)
    .filter((value): value is number => value !== null && Number.isFinite(value))
  return {
    attentionScore: average(sessions.map((session) => session.attentionScore)),
    onTaskRatio: average(sessions.map((session) => session.onTaskRatio)),
    lookingAwayCount: average(sessions.map((session) => session.lookingAwayCount)),
    gazeDurationSeconds: availableGazeDurations.length ? average(availableGazeDurations) : null,
    responseTimeSeconds: average(sessions.map((session) => session.responseTimeSeconds)),
  }
}

function buildRecentLessons(student: StudentDemoProfile): RecentLesson[] {
  return [...student.sessions].reverse().map((session) => ({
    id: session.id,
    title: session.lessonTitle,
    completedAt: session.date,
    completion: session.completionRate + "%",
    artwork: session.artwork,
    attemptCount: session.attemptCount,
    mistakeRate: session.mistakeRate,
  }))
}

function buildPerformanceRecommendation(student: StudentDemoProfile): StudentRecommendation | null {
  const lowestAccuracySession = student.sessions.reduce<StudentLearningSession | null>((lowest, session) => {
    if (!lowest || session.gestureAccuracy < lowest.gestureAccuracy) return session
    return lowest
  }, null)
  if (!lowestAccuracySession) return null

  return {
    title: lowestAccuracySession.lessonTitle + " නැවත පුහුණුව",
    description: `මෙම වාර්තාගත සැසියේ නිවැරදිභාවය ${Math.round(lowestAccuracySession.gestureAccuracy)}%යි. සෙමින් නැවත උත්සාහ කර බලමු!`,
  }
}

type PersonalizedLesson = {
  id: string
  title: string
  artwork: LessonArtworkKind
  targetCharacter: string
  gestureAccuracy: number | null
  mistakeRate: number | null
  attemptCount: number | null
  reason: string
  status: string
}

const approvedSignVideoUrls: Partial<Record<string, string>> = {
  "අ": signAUrl,
}

const signImagesByCharacter: Partial<Record<string, string>> = {
  "අ": signAImage,
}

function buildPersonalizedLesson(student: StudentDemoProfile): PersonalizedLesson {
  const weakestSession = student.sessions.reduce<StudentLearningSession | null>((weakest, session) => {
    if (!weakest || session.gestureAccuracy < weakest.gestureAccuracy) return session
    return weakest
  }, null)

  if (!weakestSession) {
    return {
      id: "alphabet-a-prototype",
      title: "අ අකුරේ සංඥාව ඉගෙනගනිමු!",
      artwork: "single-hand",
      targetCharacter: "අ",
      gestureAccuracy: null,
      mistakeRate: null,
      attemptCount: null,
      reason: "මෙය ආදර්ශන පාඩමකි. අකුර අනුව වෙන් කළ පුහුණු දත්ත තවම ලබාගත නොහැක.",
      status: "ආදර්ශන පාඩම",
    }
  }

  const accuracy = Math.round(weakestSession.gestureAccuracy)
  return {
    id: weakestSession.id,
    title: "අ අකුරේ සංඥාව ඉගෙනගනිමු!",
    artwork: "single-hand",
    targetCharacter: "අ",
    gestureAccuracy: weakestSession.gestureAccuracy,
    mistakeRate: weakestSession.mistakeRate,
    attemptCount: weakestSession.attemptCount,
    reason: `ආදර්ශන දත්තවල අඩුම නිවැරදිතාව ${accuracy}%ක් ලෙස මෙම සැසියේ වාර්තා වී ඇත. වාර්තාවෙන් අකුර අනුව ප්‍රතිඵල නොපෙන්වන නිසා “අ” මෙහි ආදර්ශන ඉලක්කයයි.`,
    status: accuracy < 60 ? "නැවත පුහුණු වෙමු" : "අමතර පුහුණුව",
  }
}

type PracticeRewardState = {
  totalXp: number
  practicesByDate: Record<string, number>
}

function localDateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}

function readPracticeRewards(studentId: string): PracticeRewardState {
  const emptyRewards: PracticeRewardState = { totalXp: 0, practicesByDate: {} }
  try {
    const stored = window.localStorage.getItem("omnisign-practice-rewards-" + studentId)
    if (!stored) return emptyRewards
    const value: unknown = JSON.parse(stored)
    if (typeof value !== "object" || value === null) return emptyRewards
    const candidate = value as Partial<PracticeRewardState>
    const validCounts = typeof candidate.practicesByDate === "object" && candidate.practicesByDate !== null
      && Object.values(candidate.practicesByDate).every((count) => Number.isInteger(count) && count >= 0)
    if (
      !Number.isInteger(candidate.totalXp) ||
      (candidate.totalXp ?? -1) < 0 ||
      !validCounts
    ) {
      return emptyRewards
    }
    return candidate as PracticeRewardState
  } catch {
    return emptyRewards
  }
}

function savePracticeRewards(studentId: string, rewards: PracticeRewardState) {
  try {
    window.localStorage.setItem("omnisign-practice-rewards-" + studentId, JSON.stringify(rewards))
    return true
  } catch {
    return false
  }
}

function getLearningLevel(accuracy: number) {
  if (accuracy >= 80) return "විශ්වාසයෙන් පුහුණු වෙනවා"
  if (accuracy >= 60) return "ඉගෙනුම් ගමනේ"
  return "පියවරෙන් පියවර ඉගෙන ගනිමු"
}

function MyLessonsPage({
  student,
  onStartNavigationLoading,
}: {
  student: StudentDemoProfile
  onStartNavigationLoading: (options?: StartNavigationLoadingOptions) => void
}) {
  const lesson = buildPersonalizedLesson(student)
  const signVideoUrl = approvedSignVideoUrls[lesson.targetCharacter] ?? null
  const signImageUrl = signImagesByCharacter[lesson.targetCharacter] ?? null
  const latestSession = student.sessions[student.sessions.length - 1]
  const progress = latestSession ? Math.round(latestSession.learningProgress) : null
  const [lessonView, setLessonView] = useState<"overview" | "lesson">("overview")
  const [isVideoPlaying, setIsVideoPlaying] = useState(false)
  const [isSlowMotion, setIsSlowMotion] = useState(false)
  const [videoError, setVideoError] = useState(false)
  const videoElementRef = useRef<HTMLVideoElement>(null)
  const videoFrameRef = useRef<HTMLDivElement>(null)
  const learningSteps = [
    { icon: "🔤", label: "අකුර හඳුනාගනිමු" },
    { icon: "▶️", label: "සංඥාව වීඩියෝවෙන් බලමු" },
    { icon: "🤲", label: "වීඩියෝව සමඟ පුහුණු වෙමු" },
    { icon: "⭐", label: "මතකයෙන් සංඥාව කරමු" },
  ]

  function toggleSignVideo() {
    const video = videoElementRef.current
    if (!video) return
    if (video.paused) {
      void video.play().catch(() => setVideoError(true))
    } else {
      video.pause()
    }
  }

  function replaySignVideo() {
    const video = videoElementRef.current
    if (!video) return
    video.currentTime = 0
    void video.play().catch(() => setVideoError(true))
  }

  function toggleSlowMotion() {
    const video = videoElementRef.current
    if (!video) return
    const nextSlowMotion = !isSlowMotion
    video.playbackRate = nextSlowMotion ? 0.5 : 1
    setIsSlowMotion(nextSlowMotion)
  }

  function openVideoFullscreen() {
    const frame = videoFrameRef.current
    if (frame && document.fullscreenEnabled) void frame.requestFullscreen()
  }

  useEffect(() => {
    setLessonView("overview")
    setIsVideoPlaying(false)
    setIsSlowMotion(false)
    setVideoError(false)
  }, [student.studentId])

  if (lessonView === "lesson") {
    return (
      <section className="my-lessons-page my-lessons-page--lesson" aria-labelledby="my-lessons-page-title">
        <header className="my-lessons-page-heading">
          <img className="my-lessons-heading-icon" src={aiPredictionIcon} alt="" aria-hidden="true" />
          <div className="my-lessons-heading-copy">
            <h1 id="my-lessons-page-title">මගේ පාඩම</h1>
            <p>{student.displayName}ගේ ඉගෙනුම් ප්‍රගතිය අනුව තෝරාගත් ආදර්ශන පාඩම</p>
          </div>
        </header>

        <div className="my-lesson-learning-layout">
          <aside className="my-lesson-assistant" aria-label="AI සහායක">
            <div className="my-lesson-assistant-art">
              <img src={aiRobotImage} alt="OmniSign AI රොබෝ සහායක" />
            </div>
            <div className="my-lesson-assistant-message">
              <span>AI සහායක</span>
              <p>ආයුබෝවන්! අද අපි {lesson.targetCharacter} අකුරේ සංඥාව ඉගෙනගනිමු. වීඩියෝව හොඳින් බලන්න.</p>
            </div>
          </aside>

          <section className="my-lesson-video-section" aria-labelledby="my-lesson-video-title">
            <header className="my-lesson-video-heading">
              <span className="my-lesson-video-letter">{lesson.targetCharacter}</span>
              <div>
                <span>අද ඉගෙනගන්නා අකුර</span>
                <h2 id="my-lesson-video-title">{lesson.title}</h2>
              </div>
            </header>
            <div className="my-lesson-video-frame" ref={videoFrameRef}>
              {signVideoUrl ? (
                <video
                  aria-label={`${lesson.targetCharacter} අකුරේ සංඥා වීඩියෝව`}
                  className="my-lesson-video"
                  src={signVideoUrl}
                  ref={videoElementRef}
                  playsInline
                  preload="metadata"
                  onPlay={() => setIsVideoPlaying(true)}
                  onPause={() => setIsVideoPlaying(false)}
                  onEnded={() => setIsVideoPlaying(false)}
                  onLoadedMetadata={(event) => {
                    event.currentTarget.playbackRate = isSlowMotion ? 0.5 : 1
                  }}
                  onError={() => setVideoError(true)}
                />
              ) : (
                <div className="my-lesson-video-placeholder">
                  <span className="my-lesson-video-play-mark" aria-hidden="true">▶</span>
                  <strong>{lesson.targetCharacter}</strong>
                  <span>අනුමත සංඥා වීඩියෝවක් තවම ලබාදී නැත</span>
                  <small>වීඩියෝවක් එක් කළ විට මෙහි පෙන්වනු ඇත</small>
                </div>
              )}
            </div>
            <div className="my-lesson-video-controls" aria-label="වීඩියෝ පාලක">
              <button type="button" onClick={toggleSignVideo} disabled={!signVideoUrl || videoError}>
                {isVideoPlaying ? "විරාමය" : "▶ වාදනය"}
              </button>
              <button type="button" onClick={replaySignVideo} disabled={!signVideoUrl || videoError}>
                නැවත බලමු
              </button>
              <button
                type="button"
                onClick={toggleSlowMotion}
                disabled={!signVideoUrl || videoError}
                aria-pressed={isSlowMotion}
              >
                {isSlowMotion ? "සාමාන්‍ය 1×" : "මන්දගාමී 0.5×"}
              </button>
              <button
                type="button"
                onClick={openVideoFullscreen}
                disabled={!document.fullscreenEnabled}
              >
                පූර්ණ තිරය
              </button>
            </div>
            {!signVideoUrl ? (
              <p className="my-lesson-video-note">මෙම අකුර සඳහා අනුමත වීඩියෝවක් තවම ලබාදී නැත.</p>
            ) : videoError ? (
              <p className="my-lesson-video-note my-lesson-video-note--error" role="alert">
                මෙම වීඩියෝව මෙම බ්‍රවුසරයේ ධාවනය කළ නොහැක. වීඩියෝ ගොනුවේ ආකෘතිය සහ කෝඩෙක් පරීක්ෂා කරන්න.
              </p>
            ) : null}
          </section>

          <aside className="my-lesson-information" aria-label="පාඩමේ තොරතුරු">
            <div className="my-lesson-information-heading">
              <h2>පාඩමේ තොරතුරු</h2>
            </div>
            <div className="my-lesson-sign-image-wrap">
              {signImageUrl && (
                <img
                  className="my-lesson-sign-image"
                  src={signImageUrl}
                  alt={`${lesson.targetCharacter} අකුරේ අත් සංඥාව`}
                />
              )}
            </div>
          </aside>
        </div>

        <ol className="my-lesson-learning-steps" aria-label="ඉගෙනුම් පියවර">
          {learningSteps.map((step, index) => (
            <li className={index === 0 ? "my-lesson-learning-step my-lesson-learning-step--active" : "my-lesson-learning-step"} key={step.label}>
              <span className="my-lesson-step-icon" aria-hidden="true">{step.icon}</span>
              <span className="my-lesson-step-number">{index + 1}</span>
              <span className="my-lesson-step-label">{step.label}</span>
              {index < learningSteps.length - 1 && <span className="my-lesson-step-connector" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        <button
          className="my-lesson-start-button my-lesson-open-button"
          type="button"
          onClick={() => {
            setLessonView("overview")
            onStartNavigationLoading({
              onComplete: () => {
                window.requestAnimationFrame(() => window.scrollTo({
                  top: 0,
                  behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                }))
              },
            })
          }}
        >
          <span>මගේ පාඩම් වෙත ආපසු</span>
          <ActivitySectionIcon name="arrow" />
        </button>
      </section>
    )
  }

  return (
    <section className="my-lessons-page" aria-labelledby="my-lessons-page-title">
      <header className="my-lessons-page-heading">
        <img className="my-lessons-heading-icon" src={aiPredictionIcon} alt="" aria-hidden="true" />
        <div className="my-lessons-heading-copy">
          <h1 id="my-lessons-page-title">මගේ පාඩම</h1>
          <p>ඔයාගේ ඉගෙනුම් ප්‍රගතියට ගැළපෙන පාඩම්!</p>
        </div>
      </header>

      <div className="my-lessons-dashboard-cards">
        <article className="my-lessons-dashboard-card my-lessons-dashboard-card--progress">
          <h2>මගේ ප්‍රගතිය</h2>
          <div
            className="my-lessons-progress-ring"
            role="img"
            aria-label={progress === null ? "ප්‍රගති දත්ත නොමැත" : `ආදර්ශන ඉගෙනුම් ප්‍රගතිය ${progress}%`}
            style={{ background: `conic-gradient(#4f9cf5 ${progress ?? 0}%, rgba(255,255,255,.82) 0)` }}
          >
            <span>{lesson.targetCharacter}</span>
          </div>
          <strong className="my-lessons-card-value">{progress === null ? "—" : `${progress}%`}</strong>
          <p>{progress === null ? "ප්‍රගති දත්ත නොමැත" : "ආදර්ශන ඉගෙනුම් ප්‍රගතිය"}</p>
        </article>

        <article className="my-lessons-dashboard-card my-lessons-dashboard-card--practice">
          <h2>තව පුහුණු වෙමු</h2>
          <span className="my-lessons-card-letter">{lesson.targetCharacter}</span>
          <p>අකුර “අ” තව ටිකක් පුහුණු වෙමු!</p>
          <span className="my-lessons-demo-label">ආදර්ශන ඉලක්කය</span>
          <button type="button" className="my-lessons-card-button" disabled>
            තව පුහුණු වෙමු
          </button>
        </article>

        <article className="my-lessons-dashboard-card my-lessons-dashboard-card--goal">
          <h2>අද ඉලක්කය</h2>
          <span className="my-lessons-card-letter">{lesson.targetCharacter}</span>
          <p>අකුර “අ” එක් වරක් පුහුණු වෙමු!</p>
          <span className="my-lessons-goal-indicator" aria-hidden="true">
            <span />
          </span>
          <button type="button" className="my-lessons-card-button" disabled>
            ඉලක්කය සපුරමු
          </button>
        </article>
      </div>

      <aside className="my-lessons-tutor-message" aria-label="AI Tutor පණිවිඩය">
        <img src={aiPredictionIcon} alt="" aria-hidden="true" />
        <p>ඔයා හොඳින් ඉගෙනගන්නවා! තව ටිකක් පුහුණු වෙමු.</p>
        <button
          className="my-lessons-open-lesson-button"
          type="button"
          onClick={() => {
            setLessonView("lesson")
            onStartNavigationLoading({
              message: "ඔයාට ගැළපෙන පාඩම සූදානම් කරනවා...",
              onComplete: () => {
                window.requestAnimationFrame(() => window.scrollTo({
                  top: 0,
                  behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
                }))
              },
            })
          }}
        >
          ✨ මගේ පාඩම බලමු
        </button>
      </aside>
    </section>
  )
}

export function StudentDashboardSidebar({
  activeItem,
  onNavigate,
}: {
  activeItem: SidebarIconName
  onNavigate: (itemId: SidebarIconName) => void
}) {
  return (
    <aside className="student-dashboard-sidebar" aria-label="Student dashboard sidebar">
      <nav className="student-dashboard-navigation" aria-label="Student dashboard">
        {sidebarItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={activeItem === item.id ? "student-dashboard-button is-active" : "student-dashboard-button"}
            aria-current={activeItem === item.id ? "page" : undefined}
          >
            <span className="student-dashboard-button-icon">
              <SidebarIcon name={item.icon} />
            </span>
            <span className="student-dashboard-button-label">{item.label}</span>
          </button>
        ))}
      </nav>
    </aside>
  )
}

export function StudentDashboardLoading({
  message,
  className,
  isFadingOut = false,
}: { message?: string; className?: string; isFadingOut?: boolean } = {}) {
  const classes = [
    "student-dashboard-navigation-loading",
    isFadingOut ? "is-fading-out" : "",
    className ?? "",
  ].filter(Boolean).join(" ")

  return (
    <div
      className={classes}
      aria-hidden={message ? undefined : true}
      aria-live={message ? "polite" : undefined}
      role={message ? "status" : undefined}
    >
      <div className="student-dashboard-loading-content">
        <div className="student-dashboard-loading-track">
          <div className="student-dashboard-loading-robot">
            <img src={aiPredictionIcon} alt="" />
            <span className="student-dashboard-loading-foot student-dashboard-loading-foot--left" />
            <span className="student-dashboard-loading-foot student-dashboard-loading-foot--right" />
            <span className="student-dashboard-loading-shadow" />
          </div>
        </div>
        {message && <p className="student-dashboard-loading-message">{message}</p>}
      </div>
    </div>
  )
}

function isSidebarSectionId(value: string | undefined): value is SidebarIconName {
  return sidebarItems.some((item) => item.id === value)
}

export default function StudentDashboard({ studentId }: { studentId: string }) {
  const localStudent = getDemoStudentById(studentId)
  const [initialTransition] = useState(() => consumePendingNavigationTransition("/student-dashboard"))
  const initialSection = isSidebarSectionId(initialTransition?.targetSection)
    ? initialTransition.targetSection
    : "home"
  const [dashboard, setDashboard] = useState<StudentDashboardResponse | null>(null)
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading")
  const [retryCount, setRetryCount] = useState(0)
  const [practiceRewards, setPracticeRewards] = useState(() => readPracticeRewards(studentId))
  const [activeSidebarItem, setActiveSidebarItem] = useState<SidebarIconName>(initialSection)
  const pendingCompletionItemRef = useRef<SidebarIconName | null>(
    initialTransition && initialSection !== "home" ? initialSection : null,
  )
  const [activeActivity, setActiveActivity] = useState<PracticeActivity | null>(null)
  const [practiceStarted, setPracticeStarted] = useState(false)
  const [practiceCompleted, setPracticeCompleted] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const {
    isLoadingVisible,
    isLoadingFadingOut,
    loadingMessage,
    loadingAnimationKey,
    startNavigationLoading,
    navigateToPage,
  } = useNavigationLoading(initialTransition)

  useEffect(() => {
    setPracticeRewards(readPracticeRewards(studentId))
  }, [studentId])

  useEffect(() => {
    let active = true
    setLoadState("loading")
    fetchStudentDashboard(studentId)
      .then((result) => {
        if (!active) return
        setDashboard(result)
        setLoadState("ready")
      })
      .catch(() => {
        if (!active) return
        setLoadState("error")
      })
    return () => {
      active = false
    }
  }, [studentId, retryCount])

  useEffect(() => {
    if (loadState === "loading" || isLoadingVisible) return
    const itemToComplete = pendingCompletionItemRef.current
    if (!itemToComplete) return
    pendingCompletionItemRef.current = null

    if (itemToComplete === "settings") {
      setSettingsOpen(true)
      return
    }
    if (itemToComplete === "home" || itemToComplete === "my-lessons" || itemToComplete === "progress" || itemToComplete === "games") {
      window.requestAnimationFrame(() => window.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }))
      return
    }

    if (itemToComplete === "lessons") return
  }, [isLoadingVisible, loadState])

  const showNavigationLoading = loadState === "loading" || isLoadingVisible

  useScrollLock(showNavigationLoading || Boolean(activeActivity) || settingsOpen)

  useEffect(() => {
    if (!activeActivity && !settingsOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveActivity(null)
        setSettingsOpen(false)
        setPracticeStarted(false)
        setPracticeCompleted(false)
      }
    }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [activeActivity, settingsOpen])

  function navigateToSection(itemId: SidebarIconName) {
    if (itemId === "lessons") {
      navigateToPage("/learning-lessons")
      return
    }

    setActiveActivity(null)
    setPracticeStarted(false)
    setPracticeCompleted(false)
    setSettingsOpen(false)
    setActiveSidebarItem(itemId)
    pendingCompletionItemRef.current = itemId
    startNavigationLoading()
  }

  if (!localStudent) return null

  if (loadState !== "ready" || !dashboard) {
    return (
      <>
        <SiteNavbar
          studentProfile
          studentDisplayName={localStudent.displayName}
          studentGrade={localStudent.grade}
        />
        <div
          className={
            activeSidebarItem === "my-lessons"
              ? "student-dashboard student-dashboard--my-lessons"
              : activeSidebarItem === "progress"
                ? "student-dashboard student-dashboard--my-progress"
                : activeSidebarItem === "games"
                  ? "student-dashboard student-dashboard--games"
                : "student-dashboard"
          }
        >
          <StudentDashboardSidebar activeItem={activeSidebarItem} onNavigate={navigateToSection} />
          <main
            className={
              activeSidebarItem === "my-lessons"
                ? "student-dashboard-content my-lessons-content"
                : activeSidebarItem === "progress"
                  ? "student-dashboard-content my-progress-content"
                  : activeSidebarItem === "games"
                    ? "student-dashboard-content games-content"
                  : "student-dashboard-content"
            }
            id="student-dashboard-top"
          >
            {activeSidebarItem === "games" ? (
              <GamesActivitiesView studentId={studentId} />
            ) : activeSidebarItem === "my-lessons" && loadState === "error" ? (
              <MyLessonsPage student={localStudent} onStartNavigationLoading={startNavigationLoading} />
            ) : activeSidebarItem === "progress" && loadState === "error" ? (
              <MyProgressView
                student={localStudent}
                dashboard={null}
                loadState={loadState}
                onRetry={() => setRetryCount((count) => count + 1)}
              />
            ) : loadState === "error" ? (
              <div className="student-dashboard-api-state">
                <div role="alert">
                  <p>{"\u0daf\u0dad\u0dca\u0dad\u0020\u0dbd\u0db6\u0dcf\u0d9c\u0dd0\u0db1\u0dd3\u0db8\u0da7\u0020\u0db1\u0ddc\u0dc4\u0dd0\u0d9a\u0dd2\u0020\u0dc0\u0dd2\u0dba\u002e"}</p>
                  <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
                    {"\u0db1\u0dd0\u0dc0\u0dad\u0020\u0d8b\u0dad\u0dca\u0dc3\u0dcf\u0dc4\u0020\u0d9a\u0dbb\u0db1\u0dca\u0db1"}
                  </button>
                </div>
              </div>
            ) : null}
          </main>
        </div>
        {showNavigationLoading && (
          <StudentDashboardLoading
            key={loadingAnimationKey}
            message={loadingMessage}
            isFadingOut={loadState !== "loading" && isLoadingFadingOut}
          />
        )}
        {settingsOpen && (
          <div className="student-dashboard-dialog-backdrop">
            <section className="student-dashboard-dialog student-dashboard-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="student-settings-title">
              <button className="student-dashboard-dialog-close" type="button" onClick={() => setSettingsOpen(false)} aria-label="කවුළුව වසන්න" autoFocus>×</button>
              <span className="student-dashboard-dialog-kicker">OmniSign SL</span>
              <h2 id="student-settings-title">සැකසුම්</h2>
              <p className="student-dashboard-dialog-description">භාෂාව වෙනස් කිරීම ඉහළ මෙනුවෙන් කළ හැකිය. පුහුණු XP සහ ඉලක්ක ඔබගේ මෙම උපකරණයේ පමණක් සුරැකේ; ගිණුම් සමමුහුර්තකරණය තවම සම්බන්ධ කර නැත.</p>
              <button className="recommended-lesson-button student-dashboard-dialog-action" type="button" onClick={() => setSettingsOpen(false)}>හරි</button>
            </section>
          </div>
        )}
      </>
    )
  }

  const student = mergeApiDashboard(localStudent, dashboard)
  const summaryCards = buildStudentSummaryCards(student)
  const learningProgressData = buildLearningProgressData(student)
  const eyeGazeMetrics = buildEyeGazeMetrics(student)
  const recentLessons = buildRecentLessons(student)
  const recommendation = buildPerformanceRecommendation(student)
  const averageGestureAccuracy = average(student.sessions.map((session) => session.gestureAccuracy))
  const todayPracticeCount = practiceRewards.practicesByDate[localDateKey()] ?? 0
  const dailyPracticeGoal = 5

  function openPractice(activity: PracticeActivity) {
    setActiveActivity(activity)
    setPracticeStarted(false)
    setPracticeCompleted(false)
  }

  function completePractice() {
    const today = localDateKey()
    const nextRewards: PracticeRewardState = {
      totalXp: practiceRewards.totalXp + 10,
      practicesByDate: {
        ...practiceRewards.practicesByDate,
        [today]: (practiceRewards.practicesByDate[today] ?? 0) + 1,
      },
    }
    setPracticeRewards(nextRewards)
    savePracticeRewards(studentId, nextRewards)
    setPracticeCompleted(true)
  }

  return (
    <>
      <SiteNavbar
        studentProfile
        studentDisplayName={student.displayName}
        studentGrade={student.grade}
      />
      <div
        className={
          activeSidebarItem === "my-lessons"
            ? "student-dashboard student-dashboard--my-lessons"
            : activeSidebarItem === "progress"
              ? "student-dashboard student-dashboard--my-progress"
            : activeSidebarItem === "games"
              ? "student-dashboard student-dashboard--games"
              : "student-dashboard"
        }
      >
        <StudentDashboardSidebar activeItem={activeSidebarItem} onNavigate={navigateToSection} />
        <main
          className={
            activeSidebarItem === "my-lessons"
              ? "student-dashboard-content my-lessons-content"
              : activeSidebarItem === "progress"
                ? "student-dashboard-content my-progress-content"
              : activeSidebarItem === "games"
                ? "student-dashboard-content games-content"
                : "student-dashboard-content"
          }
          id="student-dashboard-top"
        >
          {activeSidebarItem === "games" ? (
            <GamesActivitiesView studentId={studentId} />
          ) : activeSidebarItem === "my-lessons" ? (
            <MyLessonsPage student={student} onStartNavigationLoading={startNavigationLoading} />
          ) : activeSidebarItem === "progress" ? (
            <MyProgressView student={student} dashboard={dashboard} loadState="ready" />
          ) : (
            <>
          <section className="student-dashboard-banner" aria-labelledby="student-dashboard-greeting">
            <img
              className="student-dashboard-image"
              src={studentDashboardImage}
              alt=""
              aria-hidden="true"
            />
            <div className="student-dashboard-banner-copy">
              <h1 id="student-dashboard-greeting">ආයුබෝවන්, {student.displayName}!</h1>
              <p className="student-dashboard-banner-level">
                {student.grade} · {getLearningLevel(averageGestureAccuracy)}
              </p>
            </div>
          </section>
          <section className="daily-learning-goal" id="daily-learning-goal" aria-labelledby="daily-learning-goal-title">
            <div className="daily-learning-goal-copy">
              <span className="daily-learning-goal-kicker">අදට පුංචි ඉලක්කයක්</span>
              <h2 id="daily-learning-goal-title">අද පුහුණු වාර 5ක් කරමු!</h2>
              <p>{todayPracticeCount >= dailyPracticeGoal
                ? "අද ඉලක්කය සම්පූර්ණයි! නියමයි, ඔයා උත්සාහ කළා."
                : "එක පියවරක් බැගින් යමු. පුහුණු කළ සෑම පාඩමක්ම මෙහි සටහන් කරන්න."}</p>
            </div>
            <div className="daily-learning-goal-progress">
              <div className="daily-learning-goal-count">
                <strong>{Math.min(todayPracticeCount, dailyPracticeGoal)}</strong>
                <span>/ {dailyPracticeGoal} පුහුණු වාර</span>
              </div>
              <div
                className="daily-learning-goal-track"
                role="progressbar"
                aria-label="අද පුහුණු ඉලක්කය"
                aria-valuemin={0}
                aria-valuemax={dailyPracticeGoal}
                aria-valuenow={Math.min(todayPracticeCount, dailyPracticeGoal)}
              >
                <span style={{ width: Math.min((todayPracticeCount / dailyPracticeGoal) * 100, 100) + "%" }} />
              </div>
            </div>
          </section>
          <section className="student-dashboard-summary-grid" aria-label="Student learning summary">
            {summaryCards.map((card) => (
              <article className="student-summary-card" key={card.id}>
                <div className="student-summary-card-main">
                  <span
                    className="student-summary-card-icon"
                    style={{ backgroundColor: card.color }}
                    aria-hidden="true"
                  >
                    <SummaryCardIcon icon={card.icon} />
                  </span>
                  <div className="student-summary-card-copy">
                    <h2 className="student-summary-card-title">{card.title}</h2>
                    <p className="student-summary-card-subtitle">{card.subtitle}</p>
                    <strong className="student-summary-card-value">{card.value}</strong>
                    <span className="student-summary-card-description">{card.description}</span>
                  </div>
                </div>
                <div
                  className="student-summary-card-progress"
                  role="progressbar"
                  aria-label={card.title + " " + card.subtitle}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={card.progress}
                  style={{ borderColor: card.color }}
                >
                  <span
                    className="student-summary-card-progress-fill"
                    style={{ width: card.progress + "%", backgroundColor: card.color }}
                  />
                </div>
              </article>
            ))}
          </section>
          <div className="student-dashboard-analytics-row">
            <LearningProgressChart data={learningProgressData} prediction={dashboard.prediction} />
            <EyeGazeAnalytics
              metrics={eyeGazeMetrics}
            />
          </div>
          <div className="student-dashboard-bottom-row">
            <RecentLearningActivity lessons={recentLessons} onSelectLesson={(lesson) => openPractice({
              id: lesson.id,
              title: lesson.title,
              description: "මෙම වාර්තාගත පාඩම නැවත පුහුණු කර බලන්න.",
              artwork: lesson.artwork,
              lesson,
            })} />
            <RecommendedLearningActivity
              recommendation={recommendation}
              onStart={() => {
                if (!recommendation) return
                openPractice({
                  id: "recommended-" + student.studentId,
                  title: recommendation.title,
                  description: recommendation.description,
                  artwork: "paired-hands",
                })
              }}
            />
          </div>
            </>
          )}
        </main>
      </div>
      {showNavigationLoading && (
        <StudentDashboardLoading
          key={loadingAnimationKey}
          message={loadingMessage}
          isFadingOut={isLoadingFadingOut}
        />
      )}
      {activeActivity && (
        <div className="student-dashboard-dialog-backdrop">
          <section
            className="student-dashboard-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="practice-dialog-title"
          >
            <button
              className="student-dashboard-dialog-close"
              type="button"
              onClick={() => { setActiveActivity(null); setPracticeStarted(false); setPracticeCompleted(false) }}
              aria-label="කවුළුව වසන්න"
              autoFocus
            >
              ×
            </button>
            <span className="student-dashboard-dialog-art">
              <LessonIllustration kind={activeActivity.artwork} />
            </span>
            <p className="student-dashboard-dialog-kicker">
              {activeActivity.lesson ? "වාර්තාගත පාඩම" : "ආදර්ශන නිර්දේශය"}
            </p>
            <h2 id="practice-dialog-title">{activeActivity.title}</h2>
            <p className="student-dashboard-dialog-description">{activeActivity.description}</p>
            {activeActivity.lesson && (
              <div className="student-dashboard-dialog-stats">
                <span>සම්පූර්ණ කිරීම <strong>{activeActivity.lesson.completion}</strong></span>
                <span>වාර්තාගත උත්සාහ <strong>{activeActivity.lesson.attemptCount}</strong></span>
                <span>දෝෂ ප්‍රතිශතය <strong>{activeActivity.lesson.mistakeRate}%</strong></span>
              </div>
            )}
            {practiceCompleted ? (
              <div className="practice-completion-message" role="status">
                <strong>නියමයි! ඔයා උත්සාහ කළා! ✨</strong>
                <span>+10 XP · පුහුණුව ඔයාගේ මෙම උපකරණයේ සටහන් කළා.</span>
              </div>
            ) : practiceStarted ? (
              <div className="practice-instructions">
                <p>1. අත් දෙක සූදානම් කරගන්න.</p>
                <p>2. පාඩමේ සංඥාව සෙමින් නැවත කරන්න.</p>
                <p>3. සූදානම් නම්, පුහුණුව සම්පූර්ණ කළ බව සටහන් කරන්න.</p>
                <p className="practice-hardware-note">මෙය තනිව කරන පුහුණුවකි. කැමරා, Eye-Gaze හෝ Smart Glove පරීක්ෂාවක් නොවේ.</p>
              </div>
            ) : null}
            {!practiceCompleted && (
              <button
                className="recommended-lesson-button student-dashboard-dialog-action"
                type="button"
                onClick={practiceStarted ? completePractice : () => setPracticeStarted(true)}
              >
                <span>{practiceStarted ? "මම පුහුණුව කළා (+10 XP)" : "පුහුණුව ආරම්භ කරන්න"}</span>
                <ActivitySectionIcon name={practiceStarted ? "star" : "arrow"} />
              </button>
            )}
          </section>
        </div>
      )}
      {settingsOpen && (
        <div className="student-dashboard-dialog-backdrop">
          <section className="student-dashboard-dialog student-dashboard-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="student-settings-title">
            <button className="student-dashboard-dialog-close" type="button" onClick={() => setSettingsOpen(false)} aria-label="කවුළුව වසන්න" autoFocus>×</button>
            <span className="student-dashboard-dialog-kicker">OmniSign SL</span>
            <h2 id="student-settings-title">සැකසුම්</h2>
            <p className="student-dashboard-dialog-description">භාෂාව වෙනස් කිරීම ඉහළ මෙනුවෙන් කළ හැකිය. පුහුණු XP සහ ඉලක්ක ඔබගේ මෙම උපකරණයේ පමණක් සුරැකේ; ගිණුම් සමමුහුර්තකරණය තවම සම්බන්ධ කර නැත.</p>
            <button className="recommended-lesson-button student-dashboard-dialog-action" type="button" onClick={() => setSettingsOpen(false)}>හරි</button>
          </section>
        </div>
      )}
    </>
  )
}
