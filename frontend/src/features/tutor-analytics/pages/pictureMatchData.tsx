import type { ReactNode } from "react"

export type MatchCardTheme = "yellow" | "blue" | "pink" | "green" | "purple" | "peach"

export type MatchItem = {
  pairId: string
  label: string
  tint: string
  theme: MatchCardTheme
  renderIllustration: () => ReactNode
}

export type MatchLevel = {
  id: string
  number: number
  label: string
  category: string
  accent: string
  items: readonly [MatchItem, MatchItem, MatchItem, MatchItem]
}

export type ShuffledMatchCard = {
  id: string
  pairId: string
  label: string
  tint: string
  theme: MatchCardTheme
  renderIllustration: () => ReactNode
}

export const PICTURE_MATCH_LEVELS: readonly MatchLevel[] = [
  {
    id: "level-1",
    number: 1,
    label: "මට්ටම 01",
    category: "පාසල් උපකරණ",
    accent: "#3478ff",
    items: [
      {
        pairId: "pencil",
        label: "පැන්සල",
        tint: "#fff6dc",
        theme: "yellow",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              <linearGradient id="pmg-pencil-body" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffd44d" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <g transform="rotate(-35 60 60)">
              <rect x="46" y="16" width="28" height="14" rx="5" fill="#fb7185" stroke="#e11d48" strokeWidth="2.5" />
              <rect x="46" y="28" width="28" height="9" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
              <rect x="46" y="37" width="28" height="50" fill="url(#pmg-pencil-body)" stroke="#d97706" strokeWidth="2.5" />
              <line x1="55" y1="38" x2="55" y2="86" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" />
              <line x1="65" y1="38" x2="65" y2="86" stroke="#f59e0b" strokeWidth="2" />
              <polygon points="46,87 74,87 60,108" fill="#fde3bf" stroke="#c28344" strokeWidth="2.5" strokeLinejoin="round" />
              <polygon points="55,100 65,100 60,108" fill="#334155" />
            </g>
          </svg>
        ),
      },
      {
        pairId: "book",
        label: "පොත",
        tint: "#eaf6ff",
        theme: "blue",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <rect x="24" y="20" width="72" height="82" rx="10" fill="#3b82f6" stroke="#1d4ed8" strokeWidth="2.5" />
            <rect x="24" y="20" width="16" height="82" rx="5" fill="#2563eb" />
            <rect x="42" y="25" width="49" height="72" rx="6" fill="#ffffff" />
            <rect x="48" y="36" width="36" height="22" rx="5" fill="#dbeafe" stroke="#60a5fa" strokeWidth="2" />
            <path d="M55 47h22M52 67h28M52 76h20" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
            <path d="M74 20v19l6-5 6 5V20z" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
          </svg>
        ),
      },
      {
        pairId: "eraser",
        label: "මකනය",
        tint: "#ffeef3",
        theme: "pink",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <g transform="rotate(-22 60 60)">
              <rect x="24" y="38" width="72" height="44" rx="10" fill="#fda4af" stroke="#e11d48" strokeWidth="2.5" />
              <rect x="24" y="38" width="32" height="44" rx="10" fill="#60a5fa" stroke="#2563eb" strokeWidth="2.5" />
              <rect x="52" y="38" width="12" height="44" fill="#ffffff" opacity="0.9" />
              <circle cx="75" cy="54" r="3" fill="#881337" />
              <circle cx="86" cy="54" r="3" fill="#881337" />
              <path d="M76 64c3 3 7 3 9 0" fill="none" stroke="#881337" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          </svg>
        ),
      },
      {
        pairId: "school-bag",
        label: "පාසල් බෑගය",
        tint: "#eefbf3",
        theme: "green",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <path d="M44 30c0-10 32-10 32 0" fill="none" stroke="#0f766e" strokeWidth="6" strokeLinecap="round" />
            <rect x="24" y="30" width="72" height="72" rx="22" fill="#2dd4bf" stroke="#0f766e" strokeWidth="2.5" />
            <path d="M24 55c18 10 54 10 72 0" fill="none" stroke="#0f766e" strokeWidth="2.5" />
            <rect x="36" y="64" width="48" height="28" rx="10" fill="#fef08a" stroke="#ca8a04" strokeWidth="2.2" />
            <circle cx="60" cy="48" r="5" fill="#facc15" stroke="#ca8a04" strokeWidth="2" />
            <path d="M46 76h28" stroke="#ca8a04" strokeWidth="3" strokeLinecap="round" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "level-2",
    number: 2,
    label: "මට්ටම 02",
    category: "පලතුරු",
    accent: "#26b96d",
    items: [
      {
        pairId: "mango",
        label: "අඹ",
        tint: "#fff4d9",
        theme: "green",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              <linearGradient id="pmg-mango-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fb7185" />
                <stop offset="48%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#84cc16" />
              </linearGradient>
            </defs>
            <path d="M62 24c18-10 34 2 32 18-14 5-25 1-32-18Z" fill="#4ade80" stroke="#16a34a" strokeWidth="2.2" />
            <path d="M61 24c-2-7-5-11-9-12" fill="none" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
            <path
              d="M58 26c22 0 36 17 34 38-2 20-16 37-33 40-15 2-29-8-31-23-2-15 8-22 10-33 2-12 7-22 20-22Z"
              fill="url(#pmg-mango-grad)"
              stroke="#d97706"
              strokeWidth="2.5"
            />
            <ellipse cx="47" cy="48" rx="6" ry="12" transform="rotate(-18 47 48)" fill="#ffffff" opacity="0.35" />
          </svg>
        ),
      },
      {
        pairId: "banana",
        label: "කෙසෙල්",
        tint: "#fefce8",
        theme: "yellow",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <path
              d="M34 32c10 34 32 52 62 46 6-1 8 6 2 10-16 12-46 14-64-6-16-18-17-42-8-56 3-5 10-2 8 6Z"
              fill="#fde047"
              stroke="#ca8a04"
              strokeWidth="2.5"
            />
            <path
              d="M48 24c8 30 28 45 54 40 5-1 7 5 2 8-14 10-40 12-56-6-14-15-15-36-7-48 3-4 9-1 7 6Z"
              fill="#facc15"
              stroke="#ca8a04"
              strokeWidth="2.5"
            />
            <rect x="42" y="18" width="9" height="8" rx="3" fill="#78350f" />
          </svg>
        ),
      },
      {
        pairId: "apple",
        label: "ඇපල්",
        tint: "#ffeef0",
        theme: "pink",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <path d="M60 32c0-10 4-16 9-19" fill="none" stroke="#78350f" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M64 23c12-10 24-4 22 6-10 4-18 2-22-6Z" fill="#4ade80" stroke="#16a34a" strokeWidth="2" />
            <path
              d="M60 35c-18-14-40-2-37 22 3 23 17 41 37 36 20 5 34-13 37-36 3-24-19-36-37-22Z"
              fill="#fb4d5e"
              stroke="#be123c"
              strokeWidth="2.5"
            />
            <path d="M38 50c-2 10 1 18 7 23" fill="none" stroke="#fecdd3" strokeWidth="4" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        pairId: "orange",
        label: "දොඩම්",
        tint: "#fff3e6",
        theme: "blue",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="64" r="35" fill="#fb923c" stroke="#c2410c" strokeWidth="2.5" />
            <path d="M60 29v-9" stroke="#78350f" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M61 24c14-10 25-2 23 7-10 4-18 2-23-7Z" fill="#4ade80" stroke="#16a34a" strokeWidth="2" />
            <circle cx="46" cy="48" r="6" fill="#fed7aa" opacity="0.7" />
            <circle cx="72" cy="76" r="2" fill="#c2410c" opacity="0.5" />
            <circle cx="79" cy="65" r="2" fill="#c2410c" opacity="0.5" />
            <circle cx="65" cy="82" r="2" fill="#c2410c" opacity="0.5" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "level-3",
    number: 3,
    label: "මට්ටම 03",
    category: "සතුන්",
    accent: "#8a4fe8",
    items: [
      {
        pairId: "dog",
        label: "බල්ලා",
        tint: "#fff5ea",
        theme: "yellow",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <path d="M32 42 22 28c-6-8 2-15 11-9l14 11M88 42l10-14c6-8-2-15-11-9L73 30" fill="#a1623b" stroke="#78350f" strokeWidth="2.5" strokeLinejoin="round" />
            <ellipse cx="60" cy="64" rx="33" ry="30" fill="#e09f67" stroke="#9a5b2c" strokeWidth="2.5" />
            <ellipse cx="60" cy="72" rx="19" ry="14" fill="#fef3c7" />
            <circle cx="47" cy="54" r="4" fill="#1e293b" />
            <circle cx="73" cy="54" r="4" fill="#1e293b" />
            <ellipse cx="60" cy="66" rx="6" ry="4.5" fill="#1e293b" />
            <path d="M60 71v5m0 0c-4 5-9 4-11 1m11-1c4 5 9 4 11 1" fill="none" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M55 79c0 6 10 6 10 0z" fill="#fb7185" />
          </svg>
        ),
      },
      {
        pairId: "cat",
        label: "පූසා",
        tint: "#f5efff",
        theme: "purple",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <polygon points="28,50 24,22 48,36" fill="#fdba74" stroke="#c2410c" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="92,50 96,22 72,36" fill="#fdba74" stroke="#c2410c" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="31,45 28,28 43,37" fill="#fbcfe8" />
            <polygon points="89,45 92,28 77,37" fill="#fbcfe8" />
            <ellipse cx="60" cy="66" rx="34" ry="29" fill="#fed7aa" stroke="#c2410c" strokeWidth="2.5" />
            <circle cx="46" cy="60" r="4" fill="#1e293b" />
            <circle cx="74" cy="60" r="4" fill="#1e293b" />
            <polygon points="56,68 64,68 60,73" fill="#f43f5e" />
            <path d="M60 73c-3 4-7 4-9 2m9-2c3 4 7 4 9 2" fill="none" stroke="#9a3412" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M22 65h14M20 73h16M84 65h14M84 73h16" stroke="#9a3412" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        pairId: "elephant",
        label: "අලියා",
        tint: "#eaf6ff",
        theme: "blue",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <ellipse cx="26" cy="58" rx="16" ry="24" fill="#93c5fd" stroke="#2563eb" strokeWidth="2.5" />
            <ellipse cx="94" cy="58" rx="16" ry="24" fill="#93c5fd" stroke="#2563eb" strokeWidth="2.5" />
            <ellipse cx="26" cy="59" rx="9" ry="15" fill="#fbcfe8" />
            <ellipse cx="94" cy="59" rx="9" ry="15" fill="#fbcfe8" />
            <circle cx="60" cy="56" r="28" fill="#bfdbfe" stroke="#2563eb" strokeWidth="2.5" />
            <path d="M53 64v22c0 9 14 11 18 4 2-3-2-7-5-4-2 2-4 1-4-3V64" fill="#93c5fd" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="48" cy="50" r="3.8" fill="#1e293b" />
            <circle cx="72" cy="50" r="3.8" fill="#1e293b" />
          </svg>
        ),
      },
      {
        pairId: "rabbit",
        label: "හාවා",
        tint: "#eefcf4",
        theme: "green",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <ellipse cx="45" cy="30" rx="10" ry="22" transform="rotate(-8 45 30)" fill="#ffffff" stroke="#64748b" strokeWidth="2.5" />
            <ellipse cx="75" cy="30" rx="10" ry="22" transform="rotate(8 75 30)" fill="#ffffff" stroke="#64748b" strokeWidth="2.5" />
            <ellipse cx="45" cy="31" rx="5" ry="14" transform="rotate(-8 45 31)" fill="#fbcfe8" />
            <ellipse cx="75" cy="31" rx="5" ry="14" transform="rotate(8 75 31)" fill="#fbcfe8" />
            <ellipse cx="60" cy="70" rx="30" ry="26" fill="#ffffff" stroke="#64748b" strokeWidth="2.5" />
            <circle cx="48" cy="64" r="3.8" fill="#1e293b" />
            <circle cx="72" cy="64" r="3.8" fill="#1e293b" />
            <circle cx="40" cy="72" r="4.5" fill="#fbcfe8" />
            <circle cx="80" cy="72" r="4.5" fill="#fbcfe8" />
            <polygon points="56,72 64,72 60,77" fill="#f472b6" />
            <path d="M60 77c-3 4-7 4-9 2m9-2c3 4 7 4 9 2" fill="none" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "level-4",
    number: 4,
    label: "මට්ටම 04",
    category: "හැඩතල",
    accent: "#e4a719",
    items: [
      {
        pairId: "circle",
        label: "වෘත්තය",
        tint: "#eaf4ff",
        theme: "blue",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="36" fill="#60a5fa" stroke="#1d4ed8" strokeWidth="3" />
            <circle cx="49" cy="54" r="3.5" fill="#1e293b" />
            <circle cx="71" cy="54" r="3.5" fill="#1e293b" />
            <path d="M51 67c5 6 13 6 18 0" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="44" cy="39" rx="7" ry="4" transform="rotate(-30 44 39)" fill="#ffffff" opacity="0.45" />
          </svg>
        ),
      },
      {
        pairId: "triangle",
        label: "ත්‍රිකෝණය",
        tint: "#eefcf3",
        theme: "green",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <polygon points="60,20 98,94 22,94" fill="#4ade80" stroke="#15803d" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="51" cy="66" r="3.5" fill="#1e293b" />
            <circle cx="69" cy="66" r="3.5" fill="#1e293b" />
            <path d="M52 77c4 5 12 5 16 0" fill="none" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        ),
      },
      {
        pairId: "square",
        label: "චතුරස්‍රය",
        tint: "#f5efff",
        theme: "purple",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <rect x="24" y="24" width="72" height="72" rx="12" fill="#a78bfa" stroke="#6d28d9" strokeWidth="3" />
            <circle cx="48" cy="54" r="3.5" fill="#1e293b" />
            <circle cx="72" cy="54" r="3.5" fill="#1e293b" />
            <path d="M51 68c5 5 13 5 18 0" fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
            <line x1="34" y1="34" x2="48" y2="34" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.5" />
          </svg>
        ),
      },
      {
        pairId: "star",
        label: "තරුව",
        tint: "#fff8db",
        theme: "yellow",
        renderIllustration: () => (
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <polygon
              points="60,16 73,43 103,47 81,68 86,98 60,84 34,98 39,68 17,47 47,43"
              fill="#facc15"
              stroke="#ca8a04"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <circle cx="51" cy="56" r="3.2" fill="#1e293b" />
            <circle cx="69" cy="56" r="3.2" fill="#1e293b" />
            <path d="M53 67c4 4 10 4 14 0" fill="none" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
        ),
      },
    ],
  },
]

function hasAdjacentMatchingPairs(cards: ShuffledMatchCard[]): boolean {
  for (let i = 0; i < cards.length; i += 1) {
    // Check horizontal adjacency in a 4-column desktop grid (indices 0-3 and 4-7)
    if (i % 4 !== 3 && cards[i].pairId === cards[i + 1].pairId) {
      return true
    }
    // Check vertical adjacency in a 4-column desktop grid
    if (i < 4 && cards[i].pairId === cards[i + 4].pairId) {
      return true
    }
  }
  return false
}

export function createShuffledDeck(level: MatchLevel): ShuffledMatchCard[] {
  const baseCards: ShuffledMatchCard[] = level.items.flatMap((item) => [
    {
      id: `${level.id}-${item.pairId}-a`,
      pairId: item.pairId,
      label: item.label,
      tint: item.tint,
      theme: item.theme,
      renderIllustration: item.renderIllustration,
    },
    {
      id: `${level.id}-${item.pairId}-b`,
      pairId: item.pairId,
      label: item.label,
      tint: item.tint,
      theme: item.theme,
      renderIllustration: item.renderIllustration,
    },
  ])

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const deck = [...baseCards]
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      const temp = deck[i]
      deck[i] = deck[j]
      deck[j] = temp
    }
    if (!hasAdjacentMatchingPairs(deck)) {
      return deck
    }
  }

  return baseCards.sort(() => Math.random() - 0.5)
}

let sharedAudioContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtx()
    }
    if (sharedAudioContext.state === "suspended") {
      void sharedAudioContext.resume()
    }
    return sharedAudioContext
  } catch {
    return null
  }
}

function playTone(
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08,
) {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + startOffsetSec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(frequency, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.02)
  } catch {
    // Ignore audio playback errors if blocked by browser policy.
  }
}

export type GameSoundEffect = "flip" | "match" | "mismatch" | "hint" | "levelComplete" | "gameComplete"

export function playGameSound(effect: GameSoundEffect, enabled: boolean) {
  if (!enabled) return
  switch (effect) {
    case "flip":
      playTone(460, 0, 0.07, "triangle", 0.05)
      break
    case "match":
      playTone(523.25, 0, 0.12, "sine", 0.08)
      playTone(659.25, 0.09, 0.16, "sine", 0.09)
      break
    case "mismatch":
      playTone(300, 0, 0.12, "sine", 0.06)
      playTone(250, 0.11, 0.15, "sine", 0.05)
      break
    case "hint":
      playTone(587.33, 0, 0.1, "triangle", 0.07)
      playTone(783.99, 0.08, 0.14, "triangle", 0.07)
      break
    case "levelComplete":
      playTone(523.25, 0, 0.12, "sine", 0.08)
      playTone(659.25, 0.1, 0.12, "sine", 0.08)
      playTone(783.99, 0.2, 0.14, "sine", 0.09)
      playTone(1046.5, 0.32, 0.24, "sine", 0.1)
      break
    case "gameComplete":
      playTone(523.25, 0, 0.11, "sine", 0.08)
      playTone(659.25, 0.09, 0.11, "sine", 0.08)
      playTone(783.99, 0.18, 0.12, "sine", 0.09)
      playTone(1046.5, 0.28, 0.16, "sine", 0.1)
      playTone(1318.5, 0.42, 0.28, "sine", 0.1)
      break
  }
}
