import { PictureSelectionSurface, PictureTeacherPanel } from '../../features/gaze-interaction/activities/picture-selection/PictureSelectionActivity'
import { PICTURE_SI as P } from '../../features/gaze-interaction/activities/picture-selection/si'
import { interactionHub } from '../../features/gaze-interaction/interaction/hub'
import { runSyntheticInteractionCheck } from '../../features/gaze-interaction/interaction/syntheticCheck'
import { InteractionPractice, InteractionTeacherPanel } from '../../features/gaze-interaction/ui/InteractionPractice'
import { INTERACTION_SI as IT } from '../../features/gaze-interaction/localisation/interactionSi'
import { JOURNEY_SI as J } from '../../features/gaze-interaction/localisation/journeySi'
import { TeacherHelp } from '../../features/gaze-interaction/ui/TeacherHelp'
import { useEffect, useRef, useState } from 'react'
import { TrackingLab } from '../../features/gaze-interaction/ui/TrackingLab'
import { TeacherReports, ReportStorageStatus } from '../../features/gaze-interaction/ui/TeacherReports'
import { APP_SI as T } from '../../features/gaze-interaction/localisation/appSi'
import './applicationShell.css'

const sections = ['home', 'camera', 'calibration', 'results', 'history', 'reports', 'researcher', 'progress', 'settings', 'help'] as const
const names = [T.home, T.camera, T.calibration, T.results, T.history, T.reports, T.researcher, J.progress, J.settings, J.help]
function route() { const hash = location.hash.slice(1); return hash === 'researcher' || hash.startsWith('researcher/') ? hash : hash.startsWith('teacher/') && sections.includes(hash.split('/')[1] as typeof sections[number]) ? hash : 'learner' }
export function ApplicationShell() {
  const [practice, setPractice] = useState(false)
  const [pictures, setPictures] = useState(false)
  const openPictures = () => { if (!interactionHub.openCompatiblePractice(researcher ? 'picture-debug' : 'pictures')) setPictures(true) }
  const [syntheticResult, setSyntheticResult] = useState<ReturnType<typeof runSyntheticInteractionCheck> | null>(null)
  const openPractice = () => { if (!interactionHub.openCompatiblePractice()) setPractice(true) }
  const preparePractice = () => { setPractice(false); setPictures(false); setLaunch(n => n + 1) }
  const helpDialog = useRef<HTMLDialogElement>(null)
  const [cameraOn, setCameraOn] = useState(false), [calibrationOpen, setCalibrationOpen] = useState(false)
  const [page, setPage] = useState(route), [help, setHelp] = useState(false), [launch, setLaunch] = useState(0)
  useEffect(() => { const update = () => { setPage(route()); setPractice(false); setPictures(false) }; addEventListener('hashchange', update); return () => removeEventListener('hashchange', update) }, [])
  useEffect(() => { if (help) helpDialog.current?.showModal() }, [help])
  const teacher = page.startsWith('teacher/'), researcher = page.includes('researcher'), section = teacher ? page.split('/')[1] : 'home'
  const navigate = (next: string) => { location.hash = next }
  return <div className="omnisign-app" lang={researcher ? 'en' : 'si'}>
    <header lang="si" className="app-header"><a className="brand" href="#learner">{T.brand}</a><span aria-live="polite" className="global-camera-status">{cameraOn ? T.cameraOn : T.cameraOff} / {calibrationOpen ? T.calibrationActive : T.calibrationReady}</span><nav aria-label={T.navigation}><a href="#learner" aria-current={page === 'learner' ? 'page' : undefined}>{T.learner}</a><a href="#teacher/home" aria-current={teacher ? 'page' : undefined}>{T.teacher}</a><button onClick={() => setHelp(true)}>{T.help}</button></nav></header>
    {teacher && <nav className="teacher-navigation" aria-label={T.teacherTitle}>{sections.filter(id => !['calibration', 'reports', 'researcher'].includes(id)).map(id => <a href={`#teacher/${id}`} key={id} aria-current={section === id ? 'page' : undefined}>{({camera: J.prepare, results: J.results, history: J.history} as Record<string, string>)[id] ?? names[sections.indexOf(id)]}</a>)}</nav>}
    <main className="app-main" id="main-content">
      {pictures && <PictureSelectionSurface researcher={researcher} onClose={() => setPictures(false)} onCalibrate={preparePractice}/>}
      {(page === 'learner' || researcher) && practice && <InteractionPractice onClose={() => setPractice(false)} onCalibrate={preparePractice}/>}
      {page === 'learner' && !practice && !pictures && <section aria-label={T.greeting}><h1>{T.greeting}</h1><p>{T.choose}</p><div className="activity-grid">
        {[['eyes', T.eyes, '◉'], ['signs', T.signs, '✋'], ['letters', T.letters, 'අ'], ['talk', T.talk, '☏']].map(([id, label, icon]) => <button className="activity-tile" key={id} onClick={id === 'eyes' ? () => setLaunch(n => n + 1) : undefined} disabled={id !== 'eyes'}><span aria-hidden="true" className="activity-icon">{icon}</span><strong>{label}</strong>{id !== 'eyes' && <span>{T.unavailable}</span>}</button>)}
      </div><section className="app-card m03-practice-entry" aria-label={IT.title}><h2>{IT.title}</h2><button className="interaction-target" onClick={openPractice}>{IT.start}</button></section><section className="app-card" aria-label={P.title}><button className="interaction-target" onClick={openPictures}>{P.title}</button></section><p>{J.begin}</p><button onClick={() => setHelp(true)}>{J.call}</button></section>}
      {teacher && <><h1>{names[sections.indexOf(section as typeof sections[number])]}</h1>{['home', 'results', 'history', 'reports'].includes(section) && <TeacherReports section={section}/>}</>}
      {teacher && ['calibration', 'camera'].includes(section) && <section className="app-card"><p>{T.setupHint}</p><p>{J.begin}</p><button onClick={() => setLaunch(n => n + 1)}>{T.eyes}</button><ReportStorageStatus/></section>}
      {researcher && <section className="app-card" aria-label="M03 development entry"><h2>M03 Hands-Free Practice</h2>
        <p>Live practice reuses a compatible independently validated model in its existing coordinate surface. Otherwise use mouse, touch or keyboard, or start calibration. No physical accuracy claim.</p>
        <button onClick={openPractice}>Open M03 Practice</button><button onClick={openPictures}>Open Picture Selection</button>
        <button onClick={() => setSyntheticResult(runSyntheticInteractionCheck())}>Run isolated synthetic M03 check</button>
        <p>Synthetic checks do not use the camera, enable live gaze, or save physical research results. Real webcam testing still requires calibration, validation and fresh eligible tracking.</p>
        {syntheticResult && <pre role="status" aria-label="Synthetic M03 result">{JSON.stringify(syntheticResult, null, 2)}</pre>}
      </section>}
      <TrackingLab onCameraChange={setCameraOn} onCalibrationChange={setCalibrationOpen} presentation={practice ? 'hidden' : researcher ? page.endsWith('/all') ? 'researcher-all' : 'researcher' : page === 'teacher/camera' ? 'teacher-camera' : page === 'teacher/calibration' ? 'teacher-calibration' : 'hidden'} launchRequest={launch}/>
      {teacher && ['settings', 'results'].includes(section) && <><InteractionTeacherPanel/><PictureTeacherPanel settings={section === 'settings'}/></>}
      {researcher && <><InteractionTeacherPanel technical/><PictureTeacherPanel/></>}
      {teacher && section === 'help' && <TeacherHelp/>}
      {teacher && section === 'progress' && <section className="app-card"><p>{T.noLearning}</p><a href="#teacher/results">{J.results}</a></section>}
      {teacher && section === 'settings' && <section className="app-card"><p>{T.privacy}</p><a href="#teacher/camera">{T.camera}</a><p><a href="#researcher">{J.advanced}</a></p><a href="#teacher/reports">{T.reports}</a></section>}
      {researcher && <details className="app-card"><summary>Saved technical research comparisons</summary><TeacherReports section="results" technical/></details>}
      {teacher && <p className="role-note">{T.noAuth}</p>}
      {researcher && !teacher && <p><button onClick={() => navigate('teacher/home')}>{T.teacher}</button> {T.noAuth}</p>}
    </main>
    {help && <dialog ref={helpDialog} onCancel={() => setHelp(false)} className="app-help" aria-label={T.help}><h2>{T.help}</h2><p>{J.local}</p><p>{J.camera}</p><a href="#teacher/help" onClick={() => setHelp(false)}>{J.help}</a><button autoFocus onClick={() => { setHelp(false); navigate('teacher/camera') }}>{T.camera}</button><button onClick={() => setHelp(false)}>{T.close}</button></dialog>}
  </div>
}
