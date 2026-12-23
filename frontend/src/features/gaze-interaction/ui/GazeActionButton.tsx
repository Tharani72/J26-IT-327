import { GazeActionButton as SharedAction } from './GazeNavigation'
export interface FreshControlPoint { x: number; y: number; timestampMs: number; contextId: string }
/** Compatibility adapter. A raw point alone never grants interaction authority. */
export function GazeActionButton({ label, onClick, disabled = false }: { label: string; onClick: () => void; point?: FreshControlPoint | null; disabled?: boolean }) {
  return <SharedAction onClick={onClick} disabled={disabled}>{label}</SharedAction>
}
