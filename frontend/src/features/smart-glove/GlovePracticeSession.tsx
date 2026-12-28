import React, { useState, useEffect, useRef } from 'react';
import { submitGloveAttemptToBackend, fetchReferenceAnglesFromBackend } from '../../services/smartGloveApi';
import { supabase } from '../../services/supabase';

export interface SignLetter {
  id: string;
  letter: string;
  name: string;
  type: 'vowel' | 'consonant' | 'special';
  progress: number;
  stars: number;
  isDynamic: boolean;
}

interface Props {
  letter: SignLetter;
  onClose: () => void;
}

// 🎥 public folder එකේ දැනට වීඩියෝ තියෙන සිංහල අකුරු 5
const AVAILABLE_SIGN_VIDEOS = ['අ', 'ආ', 'ඇ', 'ඈ', 'ඉ'];

// 🎨 ඇඟිලි 5ට පොඩි ළමයින් ආස හිතෙන පාට සහ සිංහල නම්
const FINGER_CONFIG = [
  { key: 'thumb' as const, label: 'මහපටැඟිල්ල', short: 'මහපට', eng: 'Thumb', icon: '👍', color: '#0284c7', grad: 'linear-gradient(90deg, #38bdf8, #0284c7)', bg: '#e0f2fe', border: '#bae6fd' },
  { key: 'index' as const, label: 'දබරැඟිල්ල', short: 'දබර', eng: 'Index', icon: '☝️', color: '#e11d48', grad: 'linear-gradient(90deg, #fb7185, #e11d48)', bg: '#ffe4e6', border: '#fecdd3' },
  { key: 'middle' as const, label: 'මැදැඟිල්ල', short: 'මැද', eng: 'Middle', icon: '🖐️', color: '#059669', grad: 'linear-gradient(90deg, #34d399, #059669)', bg: '#d1fae5', border: '#a7f3d0' },
  { key: 'ring' as const, label: 'වෙදැඟිල්ල', short: 'වෙද', eng: 'Ring', icon: '💍', color: '#ea580c', grad: 'linear-gradient(90deg, #fb923c, #ea580c)', bg: '#ffedd5', border: '#fed7aa' },
  { key: 'little' as const, label: 'සුළැඟිල්ල', short: 'සුළැඟිලි', eng: 'Little', icon: '🤙', color: '#9333ea', grad: 'linear-gradient(90deg, #c084fc, #9333ea)', bg: '#f3e8ff', border: '#e9d5ff' },
];

export const GlovePracticeSession: React.FC<Props> = ({ letter, onClose }) => {
  const [isGuiding, setIsGuiding] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sessionStartTime] = useState<number>(Date.now());
  const [recordedDuration, setRecordedDuration] = useState<number>(0);
  const [videoError, setVideoError] = useState(false);

  // 1. Live Glove Angles (From ESP32)
  const [liveAngles, setLiveAngles] = useState({ thumb: 0, index: 0, middle: 0, ring: 0, little: 0 });
  const [isGloveConnected, setIsGloveConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // 2. Dynamic Target Angles from Database (Teacher Ground-Truth)
  const [targetAngles, setTargetAngles] = useState({ thumb: 20, index: 80, middle: 85, ring: 85, little: 85 });
  const [, setTargetRanges] = useState<any>(null);
  const [isLoadingTarget, setIsLoadingTarget] = useState(true);

  // 3. Dynamic Realtime Accuracy State
  const [liveAccuracy, setLiveAccuracy] = useState<number>(0);

  useEffect(() => {
    setVideoError(false);
  }, [letter.id]);

  // 🔌 WebSocket Connection to ESP32
  useEffect(() => {
    try {
      const ws = new WebSocket('ws://localhost:81');
      wsRef.current = ws;

      ws.onopen = () => setIsGloveConnected(true);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.angles) {
            setLiveAngles(data.angles);
            setIsGloveConnected(true);
          }
        } catch (e) {}
      };
      ws.onerror = () => setIsGloveConnected(false);
      ws.onclose = () => setIsGloveConnected(false);
    } catch (err) {
      setIsGloveConnected(false);
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // 📥 ගුරු Target Angles -> Node.js Backend API එක හරහා ලබාගැනීම
  useEffect(() => {
    const fetchTargetFromDb = async () => {
      setIsLoadingTarget(true);
      try {
        const res = await fetchReferenceAnglesFromBackend(letter.id);

        if (res.success && res.data && res.data.length > 0) {
          const data = res.data;
          const avgThumb = Math.round(data.reduce((a: any, b: any) => a + Number(b.thumb), 0) / data.length);
          const avgIndex = Math.round(data.reduce((a: any, b: any) => a + Number(b.index_finger), 0) / data.length);
          const avgMiddle = Math.round(data.reduce((a: any, b: any) => a + Number(b.middle), 0) / data.length);
          const avgRing = Math.round(data.reduce((a: any, b: any) => a + Number(b.ring), 0) / data.length);
          const avgLittle = Math.round(data.reduce((a: any, b: any) => a + Number(b.little), 0) / data.length);

          setTargetAngles({ thumb: avgThumb, index: avgIndex, middle: avgMiddle, ring: avgRing, little: avgLittle });
          setTargetRanges({
            thumb: [Math.min(...data.map((d: any) => d.thumb)), Math.max(...data.map((d: any) => d.thumb))],
            index: [Math.min(...data.map((d: any) => d.index_finger)), Math.max(...data.map((d: any) => d.index_finger))],
            middle: [Math.min(...data.map((d: any) => d.middle)), Math.max(...data.map((d: any) => d.middle))],
            ring: [Math.min(...data.map((d: any) => d.ring)), Math.max(...data.map((d: any) => d.ring))],
            little: [Math.min(...data.map((d: any) => d.little)), Math.max(...data.map((d: any) => d.little))],
          });
        }
      } catch (err) {
        console.error("Backend target fetch error:", err);
      } finally {
        setIsLoadingTarget(false);
      }
    };

    fetchTargetFromDb();
  }, [letter.id]);

  // 🧮 Real-Time Biomechanical Kinematic Accuracy Calculation
  useEffect(() => {
    const calculateKinematicAccuracy = () => {
      const fingers: ('thumb' | 'index' | 'middle' | 'ring' | 'little')[] = ['thumb', 'index', 'middle', 'ring', 'little'];
      let totalFingerScore = 0;

      fingers.forEach((f) => {
        const studentAngle = liveAngles[f];
        const targetAngle = targetAngles[f];
        const deviation = Math.abs(studentAngle - targetAngle);

        const accuracyForFinger = Math.max(0, 100 - (deviation / 85) * 100);
        totalFingerScore += accuracyForFinger;
      });

      const overall = Math.round(totalFingerScore / 5);
      setLiveAccuracy(overall);
    };

    calculateKinematicAccuracy();
  }, [liveAngles, targetAngles]);

  // 🦾 Real Hardware Actuation (ESP32 Tendon Pulling Command)
  const handleStartGuidance = () => {
    setIsGuiding(true);
    setSessionCompleted(false);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        action: "ACTUATE_TENDONS",
        targets: targetAngles,
        durationMs: 2000
      }));
    }

    setTimeout(() => {
      setIsGuiding(false);
      setSessionCompleted(true);

      const durationSecs = Math.max(5, Math.round((Date.now() - sessionStartTime) / 1000));
      setRecordedDuration(durationSecs);

      handleAutoSaveToProfile(durationSecs, liveAccuracy);
    }, 2000);
  };

  // 🟢 💾 Auto-Save Attempt & Progress via Node.js Backend API
  const handleAutoSaveToProfile = async (durationSecs: number, finalAccuracy: number) => {
    setIsSaving(true);
    const muscleState = finalAccuracy >= 75 ? 'Relaxed & Compliant' : 'Mild Resistance';

    const storedUser = localStorage.getItem('user');
    const loggedStudentId = storedUser ? (JSON.parse(storedUser).unique_id || 'kavisa-01') : 'kavisa-01';

    const payload = {
      studentId: loggedStudentId,
      letterId: letter.id,
      letterChar: letter.letter,
      accuracy: finalAccuracy,
      sessionDurationSecs: durationSecs,
      assistanceDurationMs: 1200,
      muscleState: muscleState,
      angles: liveAngles
    };

    try {
      const result = await submitGloveAttemptToBackend(payload);
      if (result.success) {
        console.log("✅ Data successfully verified by Node.js Backend & saved to Supabase!", result);
      } else {
        console.error("Backend returned error:", result.error);
      }
    } catch (err) {
      console.error("Error auto-saving progress via Backend:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const hasSignVideo = AVAILABLE_SIGN_VIDEOS.includes(letter.letter) && !videoError;
  const videoPath = `/${encodeURIComponent(letter.letter)}.mp4`;
  const earnedStars = liveAccuracy >= 80 ? 3 : liveAccuracy >= 50 ? 2 : 1;

  return (
    <div style={{ 
      position: 'fixed', 
      inset: 0, 
      background: 'linear-gradient(135deg, #e0f2fe 0%, #fce7f3 38%, #fef9c3 72%, #dcfce7 100%)',
      zIndex: 99999, 
      overflowY: 'auto', 
      padding: '22px 16px 40px', 
      fontFamily: "'Quicksand', 'Nunito', 'Comic Sans MS', Arial, sans-serif" 
    }}>
      
      {/* 🌟 TOP PLAYFUL HEADER */}
      <div style={{ 
        maxWidth: '1380px', 
        margin: '0 auto', 
        background: 'rgba(255, 255, 255, 0.92)', 
        backdropFilter: 'blur(18px)', 
        borderRadius: '28px', 
        padding: '14px 26px', 
        border: '3px solid #ffffff', 
        boxShadow: '0 12px 30px rgba(37, 99, 235, 0.1)', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        flexWrap: 'wrap', 
        gap: '14px' 
      }}>
        <button 
          onClick={onClose} 
          style={{ 
            background: 'linear-gradient(135deg, #ffffff, #eff6ff)', 
            border: '2px solid #93c5fd', 
            padding: '10px 22px', 
            borderRadius: '20px', 
            cursor: 'pointer', 
            fontWeight: '900', 
            fontSize: '14px',
            color: '#1e40af',
            boxShadow: '0 4px 12px rgba(59, 130, 246, 0.15)',
            transition: 'transform 0.15s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.04)'}
          onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
        >
          ⬅ හෝඩියට ආපසු
        </button>

        {/* Big Cheerful Letter Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <div style={{
            width: '58px',
            height: '58px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '34px',
            fontWeight: '900',
            boxShadow: '0 8px 18px rgba(59, 130, 246, 0.35)',
            border: '3px solid #ffffff'
          }}>
            {letter.letter}
          </div>
          <div style={{ textAlign: 'left' }}>
            <h2 style={{ margin: 0, fontSize: '22px', color: '#0f172a', fontWeight: '900' }}>
              ✨ අකුර ඉගෙන ගනිමු: <span style={{ color: '#2563eb' }}>'{letter.letter}'</span> ({letter.name})
            </h2>
            <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: '800' }}>
              {isLoadingTarget ? '⏳ සංඥා දත්ත සූදානම් වෙමින් පවතී...' : '✅ ගුරු සංඥා කෝණ සූදානම්!'}
            </span>
          </div>
        </div>

        {/* Cute Glove Status Pill */}
        <div style={{ 
          background: isGloveConnected ? 'linear-gradient(135deg, #dcfce7, #bbf7d0)' : 'linear-gradient(135deg, #fee2e2, #fecaca)', 
          border: `2px solid ${isGloveConnected ? '#4ade80' : '#fca5a5'}`, 
          padding: '9px 18px', 
          borderRadius: '22px', 
          fontWeight: '900', 
          fontSize: '13px', 
          color: isGloveConnected ? '#15803d' : '#b91c1c',
          boxShadow: '0 4px 10px rgba(0,0,0,0.05)'
        }}>
          {isGloveConnected ? '🧤 Smart Glove සක්‍රියයි!' : '🔌 Smart Glove සම්බන්ධ නැත'}
        </div>
      </div>

      {/* 🌟 MAIN 2-COLUMN PLAYFUL WORKSPACE */}
      <div style={{ 
        maxWidth: '1380px', 
        margin: '24px auto', 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))', 
        gap: '24px' 
      }}>
        
        {/* 1. LEFT CARD: TARGET VIDEO & FINGER BADGES */}
        <div style={{ 
          background: 'rgba(255, 255, 255, 0.92)', 
          backdropFilter: 'blur(18px)', 
          borderRadius: '32px', 
          padding: '26px', 
          border: '3px solid #bfdbfe', 
          boxShadow: '0 16px 36px rgba(59, 130, 246, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}>
          <div>
            {/* Card Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ margin: 0, color: '#1e3a8a', fontSize: '19px', fontWeight: '900' }}>
                🎯 1. නිවැරදි සංඥාව බලන්න
              </h3>
              <span style={{ 
                fontSize: '12px', 
                background: hasSignVideo ? '#dcfce7' : '#dbeafe', 
                color: hasSignVideo ? '#15803d' : '#1e40af', 
                padding: '5px 14px', 
                borderRadius: '16px', 
                fontWeight: '900',
                border: `1.5px solid ${hasSignVideo ? '#86efac' : '#93c5fd'}`
              }}>
                {hasSignVideo ? '🎬 වීඩියෝව සූදානම්!' : '👋 සංඥා ඉරියව්ව'}
              </span>
            </div>

            {/* 🎬 PERFECT RATIO VIDEO STAGE (කළු තීරු නැත, මුළු අතම පැහැදිලිව පෙනේ!) */}
            <div style={{ 
              width: '100%', 
              minHeight: '295px',
              background: 'linear-gradient(135deg, #e0f2fe 0%, #fef3c7 55%, #fce7f3 100%)', 
              borderRadius: '26px', 
              padding: '16px',
              boxSizing: 'border-box',
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center', 
              border: '2.5px dashed #93c5fd',
              boxShadow: 'inset 0 2px 10px rgba(255, 255, 255, 0.8)'
            }}>
              {hasSignVideo ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', width: '100%' }}>
                  <video
                    key={letter.id}
                    src={videoPath}
                    autoPlay
                    loop
                    muted
                    playsInline
                    controls
                    onError={() => setVideoError(true)}
                    style={{
                      display: 'block',
                      width: 'auto',
                      height: 'auto',
                      maxWidth: '100%',
                      maxHeight: '275px',
                      borderRadius: '20px',
                      border: '4px solid #ffffff',
                      boxShadow: '0 12px 28px rgba(30, 58, 138, 0.16)',
                    }}
                  />
                  <span style={{
                    fontSize: '12px',
                    fontWeight: '800',
                    color: '#1e40af',
                    background: 'rgba(255, 255, 255, 0.85)',
                    padding: '4px 14px',
                    borderRadius: '14px',
                    border: '1px solid #bfdbfe'
                  }}>
                    ✨ වීඩියෝව දෙස බලා '{letter.letter}' සංඥාව පුහුණු වන්න
                  </span>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '20px' }}>
                  <div style={{ fontSize: '78px', marginBottom: '8px', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.1))' }}>👌</div>
                  <p style={{ margin: 0, fontSize: '15px', color: '#1e3a8a', fontWeight: '800' }}>
                    '{letter.letter}' සංඥා ඉරියව්ව
                  </p>
                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>
                    (මෙම අකුරේ වීඩියෝව ළඟදීම එකතු වේ)
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 🎨 Cute Colorful Target Angle Badges */}
          <div style={{ 
            marginTop: '18px', 
            background: '#f8fafc', 
            padding: '14px 16px', 
            borderRadius: '20px', 
            border: '2px solid #e2e8f0' 
          }}>
            <div style={{ fontSize: '13px', fontWeight: '900', color: '#334155', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>📐</span> ඇඟිලි නැවිය යුතු කෝණ (Target Angles):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
              {FINGER_CONFIG.map((f) => (
                <div key={f.key} style={{
                  background: f.bg,
                  border: `1.5px solid ${f.border}`,
                  borderRadius: '14px',
                  padding: '8px 4px',
                  textAlign: 'center'
                }}>
                  <div style={{ fontSize: '16px' }}>{f.icon}</div>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#475569', marginTop: '2px' }}>{f.short}</div>
                  <div style={{ fontSize: '14px', fontWeight: '900', color: f.color }}>{targetAngles[f.key]}°</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. RIGHT CARD: LIVE STUDENT GLOVE & MAGIC BUTTON */}
        <div style={{ 
          background: 'rgba(255, 255, 255, 0.92)', 
          backdropFilter: 'blur(18px)', 
          borderRadius: '32px', 
          padding: '26px', 
          border: '3px solid #a7f3d0', 
          boxShadow: '0 16px 36px rgba(16, 185, 129, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}>
          <div>
            {/* Card Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ margin: 0, color: '#065f46', fontSize: '19px', fontWeight: '900' }}>
                ✋ 2. ඔයාගේ අතේ සජීවී පුහුණුව
              </h3>
              <span style={{ 
                fontSize: '14px', 
                fontWeight: '900', 
                background: liveAccuracy >= 75 ? '#dcfce7' : '#dbeafe',
                color: liveAccuracy >= 75 ? '#15803d' : '#1d4ed8',
                padding: '6px 14px',
                borderRadius: '16px',
                border: `2px solid ${liveAccuracy >= 75 ? '#4ade80' : '#93c5fd'}`
              }}>
                🌟 ගැළපීම: {liveAccuracy}%
              </span>
            </div>

            {/* Colorful Finger Progress Bars */}
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              justifyContent: 'center', 
              gap: '14px', 
              background: '#f8fafc', 
              borderRadius: '24px', 
              padding: '22px', 
              border: '2px solid #e2e8f0',
              minHeight: '295px',
              boxSizing: 'border-box'
            }}>
              {FINGER_CONFIG.map((f) => {
                const live = liveAngles[f.key];
                const target = targetAngles[f.key];
                const isMatch = Math.abs(live - target) <= 10;

                return (
                  <div key={f.key} style={{
                    background: '#ffffff',
                    padding: '10px 14px',
                    borderRadius: '16px',
                    border: `1.5px solid ${isMatch ? '#4ade80' : '#e2e8f0'}`,
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', marginBottom: '6px' }}>
                      <span style={{ fontWeight: '900', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{f.icon}</span> {f.label} <span style={{ color: '#94a3b8', fontSize: '11px' }}>({f.eng})</span>
                      </span>
                      <span style={{ fontWeight: '800', fontSize: '13px' }}>
                        <b style={{ color: f.color }}>{live}°</b> / {target}° {isMatch && '✅'}
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '12px', background: '#f1f5f9', borderRadius: '10px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
                      <div style={{ 
                        width: `${Math.min(100, (live / 85) * 100)}%`, 
                        height: '100%', 
                        background: isMatch ? 'linear-gradient(90deg, #34d399, #10b981)' : f.grad, 
                        borderRadius: '10px',
                        transition: 'width 0.15s ease' 
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Big Playful Actuate Button */}
          <button 
            disabled={isGuiding || !isGloveConnected}
            onClick={handleStartGuidance}
            style={{ 
              marginTop: '18px', 
              width: '100%', 
              background: !isGloveConnected 
                ? '#cbd5e1' 
                : isGuiding 
                ? 'linear-gradient(135deg, #f59e0b, #d97706)' 
                : 'linear-gradient(135deg, #2563eb, #4f46e5)', 
              color: '#ffffff', 
              border: '3px solid rgba(255,255,255,0.6)', 
              padding: '16px', 
              borderRadius: '22px', 
              fontWeight: '900', 
              fontSize: '16px', 
              cursor: (!isGloveConnected || isGuiding) ? 'not-allowed' : 'pointer',
              boxShadow: !isGloveConnected ? 'none' : '0 10px 24px rgba(37, 99, 235, 0.3)',
              transition: 'transform 0.15s'
            }}
          >
            {!isGloveConnected 
              ? '🔌 පළමුව Smart Glove එක සම්බන්ධ කරන්න' 
              : isGuiding 
              ? '✨ ග්ලවුස් එකෙන් ඇඟිලි මෘදුව නමමින් පවතී...' 
              : '🤖 ග්ලවුස් එකෙන් අත නවමු! (Start Guidance)'}
          </button>
        </div>
      </div>

      {/* 🎉 3. KID-FRIENDLY COMPLETION & STARS REPORT */}
      {sessionCompleted && (
        <div style={{ 
          maxWidth: '1380px', 
          margin: '24px auto', 
          background: 'rgba(255, 255, 255, 0.96)', 
          backdropFilter: 'blur(20px)', 
          borderRadius: '32px', 
          padding: '32px', 
          border: '3px solid #4ade80',
          boxShadow: '0 20px 45px rgba(16, 185, 129, 0.18)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '24px', color: '#065f46', fontWeight: '900' }}>
                🎉 නියමයි! ඔයා හරිම දක්ෂයි!
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#475569', fontWeight: '700' }}>
                '{letter.letter}' අකුරේ සංඥා පුහුණු වාර්තාව
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '28px', letterSpacing: '4px' }}>
                {[1, 2, 3].map((s) => (
                  <span key={s} style={{ filter: s <= earnedStars ? 'none' : 'grayscale(100%) opacity(30%)' }}>⭐</span>
                ))}
              </div>
              <span style={{ fontSize: '13px', color: '#059669', fontWeight: '800', background: '#ecfdf5', padding: '6px 14px', borderRadius: '14px', border: '1px solid #a7f3d0' }}>
                {isSaving ? '⏳ සේව් වෙමින් පවතී...' : '✅ ගිණුමට සේව් විය!'}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: '#eff6ff', padding: '20px', borderRadius: '22px', border: '2px solid #bfdbfe' }}>
              <div style={{ fontSize: '13px', color: '#1e40af', fontWeight: '800' }}>🎯 සංඥා නිරවද්‍යතාවය (Accuracy)</div>
              <div style={{ fontSize: '36px', fontWeight: '900', color: liveAccuracy >= 75 ? '#16a34a' : '#2563eb', margin: '6px 0' }}>{liveAccuracy}%</div>
              <span style={{ fontSize: '12px', color: '#15803d', fontWeight: '700' }}>✓ Real-time Calculated</span>
            </div>

            <div style={{ background: '#fefce8', padding: '20px', borderRadius: '22px', border: '2px solid #fde047' }}>
              <div style={{ fontSize: '13px', color: '#a16207', fontWeight: '800' }}>⏱️ පුහුණු වූ කාලය (Duration)</div>
              <div style={{ fontSize: '36px', fontWeight: '900', color: '#d97706', margin: '6px 0' }}>{recordedDuration}s</div>
              <span style={{ fontSize: '12px', color: '#b45309', fontWeight: '700' }}>ශිෂ්‍ය ගිණුමට එකතු විය</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button 
              onClick={onClose} 
              style={{ 
                background: 'linear-gradient(135deg, #10b981, #059669)', 
                color: '#fff', 
                border: 'none', 
                padding: '14px 28px', 
                borderRadius: '18px', 
                fontWeight: '900', 
                fontSize: '15px',
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(16, 185, 129, 0.3)'
              }}
            >
              ඊළඟ අකුර තෝරමු ➔
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GlovePracticeSession;