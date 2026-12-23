import type { HeadMeasurement } from '../geometry/faceGeometry'
import { SI } from '../localisation/si'
/** Diagram of native-frame alignment, not a second camera preview or distance sensor. */
export function InitialAlignmentGuide({ measurement, mirrored }: { measurement?: HeadMeasurement; mirrored: boolean }) {
  const geometry = measurement?.valid ? measurement.geometry : null
  const x = geometry ? geometry.centerPx.x / geometry.imageWidth : .5, y = geometry ? geometry.centerPx.y / geometry.imageHeight : .5
  return <svg className="alignment-map" viewBox="0 0 200 140" role="img" aria-label={SI.alignment}>
    <rect x="1" y="1" width="198" height="138" rx="14" fill="#eaf2e7" stroke="#426c56"/>
    <ellipse cx="100" cy="70" rx="36" ry="46" fill="#fffdf3" stroke="#426c56" strokeWidth="3" strokeDasharray="7 5"/>
    {geometry && <ellipse data-alignment-face="true" cx={(mirrored ? 1 - x : x) * 200} cy={y * 140}
      rx={geometry.faceWidthPx / geometry.imageWidth * 100} ry={geometry.faceHeightPx / geometry.imageHeight * 70} fill="#bda3dd55" stroke="#6e4d93" strokeWidth="2"/>}
    <path d="M95 70 H105 M100 65 V75" stroke="#426c56" strokeWidth="2"/>
  </svg>
}
