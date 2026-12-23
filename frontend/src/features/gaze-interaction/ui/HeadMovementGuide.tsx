import { HEAD_CALIBRATION_LIMITS, type HeadCalibrationCondition } from '../calibration/headAware'

/** Presentation only: changing preview orientation never changes native features. */
export function headGuideDirection(condition: HeadCalibrationCondition, mirrored: boolean) {
  const horizontal = condition.endsWith('left') ? -1 : condition.endsWith('right') ? 1 : 0
  return horizontal * (mirrored ? 1 : -1)
}
export function HeadMovementGuide({ condition, mirrored = true }: { condition: HeadCalibrationCondition; mirrored?: boolean }) {
  const rotation = condition.startsWith('yaw') || condition.startsWith('pitch')
  const horizontal = headGuideDirection(condition, mirrored)
  const vertical = condition.endsWith('up') ? -1 : condition.endsWith('down') ? 1 : 0
  const depth = condition === 'closer' || condition === 'farther'
  const instruction = condition === 'neutral' ? 'Sit comfortably, facing forward.' : condition.startsWith('yaw') ? `Turn your nose toward your ${condition.endsWith('left') ? 'left' : 'right'} shoulder. Keep your head in place.`
    : condition.startsWith('pitch') ? `Turn your face ${vertical < 0 ? 'upward' : 'downward'}. Keep your head in place.`
      : depth ? `Move your whole head ${condition === 'closer' ? 'closer to' : 'farther from'} the camera; keep your entire face visible.`
        : `Slide your whole head ${condition.replace('translate-', '')}; keep your nose facing forward. Do not turn.`
  const limits = HEAD_CALIBRATION_LIMITS
  const range = rotation ? `${limits.rotationMinDeg}?${limits.rotationMaxDeg} estimated degrees from initial neutral` : depth ? `${limits.scaleMin * 100}?${limits.scaleMax * 100}% apparent scale change` : condition === 'neutral' ? `within ${limits.neutralAngle} estimated degrees, ${limits.neutralPosition} reference-face units and ${limits.neutralScale * 100}% scale of initial neutral` : `${limits.translationMin}?${limits.translationMax} reference-face units from initial neutral`
  return <section className="head-movement-guide" aria-label="Visual head movement guide" data-condition={condition} data-preview={mirrored ? 'mirrored' : 'native'}>
    <svg viewBox="0 0 220 140" role="img" aria-label={`${condition}: ${rotation ? 'rotate head' : depth ? 'change viewing distance' : condition === 'neutral' ? 'neutral head' : 'translate whole head'}`}>
      <ellipse cx="110" cy="66" rx="34" ry="44" fill="none" stroke="#91a9b5" strokeWidth="2" strokeDasharray="4 4" />
      <g transform={`translate(${!rotation && !depth ? horizontal * 16 : 0} ${!rotation && !depth ? vertical * 12 : 0}) translate(110 66) scale(${depth ? condition === 'closer' ? 1.18 : .8 : 1}) translate(-110 -66)`}>
        <ellipse cx="110" cy="66" rx="32" ry="41" fill="#d7ecf4" stroke="#193d50" strokeWidth="2" />
        <circle cx="98" cy="57" r="3" fill="#193d50" /><circle cx="122" cy="57" r="3" fill="#193d50" />
        <path d={`M110 61 L${110 + (rotation ? horizontal * 15 : 0)} ${76 + (rotation ? vertical * 8 : 0)} L115 76`} fill="none" stroke="#193d50" strokeWidth="3" />
        <path d="M100 88 Q110 94 120 88" fill="none" stroke="#193d50" strokeWidth="2" />
      </g>
      {(horizontal !== 0 || vertical !== 0) && <g stroke="#ffbd59" strokeWidth="5" fill="none">
        <path data-testid="movement-arrow" data-horizontal={horizontal} d={horizontal ? rotation ? `M${110 - horizontal * 48} 18 Q110 -2 ${110 + horizontal * 58} 24` : `M${110 - horizontal * 38} 124 L${110 + horizontal * 58} 124` : `M170 ${66 - vertical * 35} L170 ${66 + vertical * 48}`} />
        <path d={horizontal ? `M${110 + horizontal * 48} ${rotation ? 13 : 113} L${110 + horizontal * 58} ${rotation ? 24 : 124} L${110 + horizontal * 44} ${rotation ? 29 : 135}` : `M159 ${66 + vertical * 37} L170 ${66 + vertical * 48} L181 ${66 + vertical * 37}`} />
      </g>}
      {depth && <g stroke="#ffbd59" strokeWidth="4"><path d={condition === 'closer' ? 'M55 47 L28 24 M28 24 L42 25 M28 24 L29 38 M165 91 L192 114 M192 114 L178 113 M192 114 L191 100' : 'M28 24 L55 47 M55 47 L41 46 M55 47 L54 33 M192 114 L165 91 M165 91 L179 92 M165 91 L166 105'} /></g>}
    </svg>
    <div><strong>{rotation ? 'Rotate' : depth ? 'Change distance' : condition === 'neutral' ? 'Neutral' : 'Translate ? do not rotate'}</strong><p>{instruction}</p>
      <p>Provisional proxy range: {range}.</p><small>Directions mean your own left/right. Illustration is {mirrored ? 'a mirror view' : 'an unmirrored camera view'}. Rotation direction needs your manual confirmation. Provisional research ranges; never force a movement.</small></div>
  </section>
}
