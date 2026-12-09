import { useCallback, useEffect, useRef, useState } from "react"

export const NAVIGATION_LOADING_DURATION_MS = 3000
export const NAVIGATION_LOADING_FADE_START_MS = 2700
export const NAVIGATION_TRANSITION_STORAGE_KEY = "omnisign:student-navigation-transition"

export type PendingNavigationTransition = {
  startedAt: number
  targetPath: string
  targetSection?: string
}

let activeScrollLockCount = 0
let savedOverflowState: { body: string; root: string } | null = null

function acquireScrollLock() {
  if (typeof document === "undefined") return
  if (activeScrollLockCount === 0) {
    savedOverflowState = {
      body: document.body.style.overflow,
      root: document.documentElement.style.overflow,
    }
    document.body.style.overflow = "hidden"
    document.documentElement.style.overflow = "hidden"
  }
  activeScrollLockCount += 1
}

function releaseScrollLock() {
  if (typeof document === "undefined" || activeScrollLockCount === 0) return
  activeScrollLockCount -= 1
  if (activeScrollLockCount === 0 && savedOverflowState) {
    document.body.style.overflow = savedOverflowState.body
    document.documentElement.style.overflow = savedOverflowState.root
    savedOverflowState = null
  }
}

export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    acquireScrollLock()
    return () => releaseScrollLock()
  }, [locked])
}

export function savePendingNavigationTransition(transition: PendingNavigationTransition) {
  try {
    window.sessionStorage.setItem(
      NAVIGATION_TRANSITION_STORAGE_KEY,
      JSON.stringify(transition),
    )
  } catch {
    // Ignore storage failures when sessionStorage is unavailable.
  }
}

const cachedInitialTransitions = new Map<string, PendingNavigationTransition | null>()

export function consumePendingNavigationTransition(
  expectedPath: string,
): PendingNavigationTransition | null {
  if (cachedInitialTransitions.has(expectedPath)) {
    return cachedInitialTransitions.get(expectedPath) ?? null
  }

  let transition: PendingNavigationTransition | null = null
  try {
    const raw = window.sessionStorage.getItem(NAVIGATION_TRANSITION_STORAGE_KEY)
    if (raw) {
      window.sessionStorage.removeItem(NAVIGATION_TRANSITION_STORAGE_KEY)
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed === "object" && parsed !== null) {
        const candidate = parsed as Partial<PendingNavigationTransition>
        const elapsed = Date.now() - Number(candidate.startedAt)
        if (
          candidate.targetPath === expectedPath &&
          typeof candidate.startedAt === "number" &&
          Number.isFinite(candidate.startedAt) &&
          elapsed >= 0 &&
          elapsed < 30_000
        ) {
          transition = {
            startedAt: candidate.startedAt,
            targetPath: candidate.targetPath,
            targetSection: typeof candidate.targetSection === "string" ? candidate.targetSection : undefined,
          }
        }
      }
    }
  } catch {
    transition = null
  }

  cachedInitialTransitions.set(expectedPath, transition)
  return transition
}

export function clearPendingNavigationTransition() {
  try {
    window.sessionStorage.removeItem(NAVIGATION_TRANSITION_STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
}

type LoadingState = {
  isVisible: boolean
  isFadingOut: boolean
  message?: string
  animationKey: number
}

export type StartNavigationLoadingOptions = {
  message?: string
  startedAt?: number
  onComplete?: () => void
}

export function useNavigationLoading(
  initialTransition: PendingNavigationTransition | null = null,
  onInitialComplete?: () => void,
) {
  const initialStartedAt = initialTransition?.startedAt ?? null
  const [state, setState] = useState<LoadingState>(() => {
    if (initialStartedAt === null) {
      return { isVisible: false, isFadingOut: false, animationKey: 0 }
    }
    const elapsed = Math.max(0, Date.now() - initialStartedAt)
    if (elapsed >= NAVIGATION_LOADING_DURATION_MS) {
      return { isVisible: false, isFadingOut: false, animationKey: 0 }
    }
    return {
      isVisible: true,
      isFadingOut: elapsed >= NAVIGATION_LOADING_FADE_START_MS,
      animationKey: 1,
    }
  })

  const fadeTimerRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const redirectTimerRef = useRef<number | null>(null)
  const hasCompletedInitialRef = useRef(false)
  const onInitialCompleteRef = useRef(onInitialComplete)
  onInitialCompleteRef.current = onInitialComplete

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current)
      redirectTimerRef.current = null
    }
  }, [])

  const startNavigationLoading = useCallback(
    ({ message, startedAt, onComplete }: StartNavigationLoadingOptions = {}) => {
      clearTimers()

      const originTime = startedAt ?? Date.now()
      const elapsed = Math.max(0, Date.now() - originTime)
      const remainingTotal = Math.max(0, NAVIGATION_LOADING_DURATION_MS - elapsed)
      const remainingFade = Math.max(0, NAVIGATION_LOADING_FADE_START_MS - elapsed)

      if (remainingTotal === 0) {
        setState((prev) => ({
          isVisible: false,
          isFadingOut: false,
          message: undefined,
          animationKey: prev.animationKey,
        }))
        onComplete?.()
        return
      }

      setState((prev) => ({
        isVisible: true,
        isFadingOut: elapsed >= NAVIGATION_LOADING_FADE_START_MS,
        message,
        animationKey: prev.animationKey + 1,
      }))

      if (elapsed < NAVIGATION_LOADING_FADE_START_MS) {
        fadeTimerRef.current = window.setTimeout(() => {
          fadeTimerRef.current = null
          setState((prev) => ({ ...prev, isFadingOut: true }))
        }, remainingFade)
      }

      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null
        setState((prev) => ({
          isVisible: false,
          isFadingOut: false,
          message: undefined,
          animationKey: prev.animationKey,
        }))
        onComplete?.()
      }, remainingTotal)
    },
    [clearTimers],
  )

  const navigateToPage = useCallback(
    (targetPath: string, targetSection?: string) => {
      clearTimers()
      const startedAt = Date.now()
      savePendingNavigationTransition({ startedAt, targetPath, targetSection })

      setState((prev) => ({
        isVisible: true,
        isFadingOut: false,
        message: undefined,
        animationKey: prev.animationKey + 1,
      }))

      redirectTimerRef.current = window.setTimeout(() => {
        redirectTimerRef.current = null
        window.location.assign(targetPath)
      }, 180)
    },
    [clearTimers],
  )

  useEffect(() => {
    if (initialStartedAt !== null && !hasCompletedInitialRef.current) {
      startNavigationLoading({
        startedAt: initialStartedAt,
        onComplete: () => {
          hasCompletedInitialRef.current = true
          onInitialCompleteRef.current?.()
        },
      })
    }
    return clearTimers
  }, [clearTimers, initialStartedAt, startNavigationLoading])

  return {
    isLoadingVisible: state.isVisible,
    isLoadingFadingOut: state.isFadingOut,
    loadingMessage: state.message,
    loadingAnimationKey: state.animationKey,
    startNavigationLoading,
    navigateToPage,
  }
}
