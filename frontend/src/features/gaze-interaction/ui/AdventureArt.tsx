import { memo } from 'react'
export const GardenBackdrop = memo(function GardenBackdrop() {
  return <svg className="adventure-garden" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <rect width="1280" height="720" fill="#f2fbef" />
    <circle cx="1130" cy="80" r="38" fill="#ffe8a3" />
    <path d="M0 665 Q220 595 450 667 Q800 595 1280 650 V720 H0Z" fill="#d3e7c4" />
    <path d="M0 690 Q400 640 750 695 Q1000 640 1280 688 V720 H0Z" fill="#b8d3aa" />
    {[60, 190, 1050, 1190].map((x, i) => <g key={x} transform={`translate(${x} ${685 + (i % 2) * 18})`}><path d="M0 25 V-20 M0 14 Q-20 -5 -24 8 M0 7 Q20 -12 26 0" fill="none" stroke="#416844" strokeWidth="4" /><g fill={i % 2 ? '#e9b1cb' : '#c3b9e7'}><circle cy="-25" r="13"/><circle cx="-12" cy="-14" r="13"/><circle cx="12" cy="-14" r="13"/></g><circle cy="-17" r="8" fill="#f9df91"/></g>)}
  </svg>
})
export const AdventureTarget = memo(function AdventureTarget({ flower = false }: { flower?: boolean }) {
  return <svg className="adventure-target-art" viewBox="0 0 100 100" aria-hidden="true">
    {flower ? <g fill="#ecacc5" stroke="#68405c" strokeWidth="2">{[0,60,120,180,240,300].map(degrees => <ellipse key={degrees} cx="50" cy="27" rx="14" ry="22" transform={`rotate(${degrees} 50 50)`}/>)}</g>
      : <><g stroke="#5b486c" strokeWidth="2"><path d="M48 49 C12 0 -4 21 16 48 C-1 78 29 92 48 55Z" fill="#bfb1e8"/><path d="M52 49 C88 0 104 21 84 48 C101 78 71 92 52 55Z" fill="#efb4d1"/></g><g fill="#fff2cf"><circle cx="25" cy="36" r="6"/><circle cx="75" cy="36" r="6"/><circle cx="28" cy="65" r="4"/><circle cx="72" cy="65" r="4"/></g><path d="M45 22 Q37 9 35 17 M55 22 Q63 9 65 17" fill="none" stroke="#44334f" strokeWidth="2"/><rect x="45" y="20" width="10" height="59" rx="5" fill="#44334f"/></>}
    <circle cx="50" cy="50" r="10" fill="#fff" stroke="#173d46" strokeWidth="2"/><circle cx="50" cy="50" r="4" fill="#173d46"/>
  </svg>
})
export const AdventureFriend = memo(function AdventureFriend({ condition, label }: { condition: string; label?: string }) {
  if (condition === 'neutral') return <div className="adventure-friend" role="img" aria-label={label ?? "Butterfly friend rests at neutral"}><AdventureTarget/></div>
  const bunny = /^(yaw|pitch)-/.test(condition)
  const action = condition.startsWith('yaw') ? condition.endsWith('left') ? 'turn-left' : 'turn-right' : condition.startsWith('pitch') ? condition.endsWith('up') ? 'look-up' : 'look-down' : condition
  return <svg className="adventure-friend" data-action={action} viewBox="0 0 180 145" role="img" aria-label={label ?? (bunny ? 'Bunny demonstrates head rotation, not sliding' : condition === 'neutral' ? 'Butterfly friend rests at neutral' : 'Turtle demonstrates whole-body translation or distance') }>
    <ellipse cx="90" cy="133" rx="57" ry="7" fill="#c8d8c0" />
    {bunny ? <><ellipse cx="90" cy="112" rx="36" ry="27" fill="#fff9f1" stroke="#624c62" strokeWidth="2"/>
      <g className="bunny-head"><ellipse cx="72" cy="32" rx="12" ry="29" fill="#fff9f1" stroke="#624c62" strokeWidth="2"/><ellipse cx="108" cy="32" rx="12" ry="29" fill="#fff9f1" stroke="#624c62" strokeWidth="2"/><ellipse cx="72" cy="32" rx="5" ry="21" fill="#efc7d4"/><ellipse cx="108" cy="32" rx="5" ry="21" fill="#efc7d4"/><ellipse cx="90" cy="77" rx="37" ry="33" fill="#fff9f1" stroke="#624c62" strokeWidth="2"/><circle cx="76" cy="72" r="4" fill="#45394f"/><circle cx="104" cy="72" r="4" fill="#45394f"/><path d="M85 84 Q90 78 95 84 L90 89Z" fill="#a94b72"/><path d="M90 89 Q85 98 80 91 M90 89 Q95 98 100 91" fill="none" stroke="#624c62" strokeWidth="2"/></g></>
      : <g className="turtle-body"><ellipse cx="83" cy="102" rx="42" ry="25" fill="#80ae87" stroke="#315941" strokeWidth="3"/><path d="M48 102 H120 M83 78 V126 M60 82 L106 121 M106 82 L60 121" stroke="#456b43" strokeWidth="2"/><ellipse cx="130" cy="98" rx="22" ry="19" fill="#c5dc91" stroke="#315941" strokeWidth="2"/><circle cx="137" cy="93" r="3" fill="#253f34"/><path d="M135 104 Q141 108 146 102" stroke="#315941" fill="none"/><ellipse cx="56" cy="126" rx="13" ry="7" fill="#c5dc91"/><ellipse cx="107" cy="126" rx="13" ry="7" fill="#c5dc91"/></g>}
  </svg>
})
