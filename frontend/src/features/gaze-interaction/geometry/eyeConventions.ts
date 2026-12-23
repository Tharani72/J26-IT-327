/** Landmark facts verified against MediaPipe 0.10.32; see DEV-003.2.md.
 * Anatomical identities. Horizontal direction is native image-right for both eyes.
 * Selected central lid samples, rather than an average of the full contour.
 */
export const EYE_CONVENTIONS = {
  left: { corners: [362, 263], upper: 386, lower: 374, irisCenter: 473, irisBoundary: [474, 475, 476, 477] },
  right: { corners: [33, 133], upper: 159, lower: 145, irisCenter: 468, irisBoundary: [469, 470, 471, 472] },
} as const
export type EyeSide = keyof typeof EYE_CONVENTIONS
