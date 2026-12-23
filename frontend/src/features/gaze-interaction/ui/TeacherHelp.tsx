import { JOURNEY_SI as J } from '../localisation/journeySi'

export function TeacherHelp() {
  return <section className="teacher-help" aria-label={J.help}>
    <p>{J.begin}</p>
    {J.helpSteps.map(([title, text], index) => <details className="app-card" key={title}>
      <summary><span className="help-step" aria-hidden="true">{index + 1}</span> {title}</summary>
      <svg width="100" height="70" viewBox="0 0 100 70" aria-hidden="true"><rect x="5" y="5" width="90" height="55" rx="8" fill="#e5f4ea" stroke="#356c52" strokeWidth="3"/><circle cx="50" cy="27" r="12" fill="#ffdcad"/><path d="M30 52 Q50 30 70 52" fill="#78a9d8"/><path d="M78 15l5 5 9-10" fill="none" stroke="#356c52" strokeWidth="3"/></svg>
      <p>{text}</p>
    </details>)}
  </section>
}
