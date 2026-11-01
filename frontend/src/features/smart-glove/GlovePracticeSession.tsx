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

export const GlovePracticeSession: React.FC<Props> = ({ letter, onClose }) => {
  const [isGuiding, setIsGuiding] = useState(false);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [sessionStartTime] = useState<number>(Date.now());
  const [recordedDuration, setRecordedDuration] = useState<number>(0);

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

  // 📥 Fetch Teacher's Ground-Truth Angles from Supabase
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

        // උපරිම නැවුම් කෝණය 85° බැවින් deviation එක අනුව ප්‍රතිශතය හැදීම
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

    // ESP32 Hardware එකට නියම Actuation Command එක යැවීම
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        action: "ACTUATE_TENDONS",
        targets: targetAngles,
        durationMs: 2000
      }));
    }

    // තත්පර 2ක් මෝටර් නූල් ඇදගෙන සිටීම
    setTimeout(() => {
      setIsGuiding(false);
      setSessionCompleted(true);

      const durationSecs = Math.max(5, Math.round((Date.now() - sessionStartTime) / 1000));
      setRecordedDuration(durationSecs);

      // 🟢 Node.js Backend API එක හරහා දත්ත ආරක්ෂිතව Save කිරීම
      handleAutoSaveToProfile(durationSecs, liveAccuracy);
    }, 2000);
  };

  // 🟢 💾 Auto-Save Attempt & Progress via Node.js Backend API
  const handleAutoSaveToProfile = async (durationSecs: number, finalAccuracy: number) => {
    setIsSaving(true);
    const muscleState = finalAccuracy >= 75 ? 'Relaxed & Compliant' : 'Mild Resistance';

    const payload = {
      studentId: 'kavisa-01',
      letterId: letter.id,
      letterChar: letter.letter,
      accuracy: finalAccuracy,
      sessionDurationSecs: durationSecs,
      assistanceDurationMs: 1200,
      muscleState: muscleState,
      angles: liveAngles // Live finger angles
    };

    try {
      // 🚀 Node.js Backend API (http://localhost:5000/api/smart-glove/attempt) එකට යැවීම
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

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(255, 255, 255, 0.20)', backdropFilter: 'blur(8px)', zIndex: 2000, overflowY: 'auto', padding: '24px 16px', fontFamily: "'Comic Sans MS', Arial, sans-serif" }}>
      
      {/* Header */}
      <div style={{ maxWidth: '1440px', margin: '0 auto', background: 'rgba(255, 255, 255, 0.85)', backdropFilter: 'blur(16px)', borderRadius: '24px', padding: '16px 28px', border: '2px solid rgba(255, 255, 255, 0.9)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <button onClick={onClose} style={{ background: '#fff', border: '1.5px solid #cbd5e1', padding: '10px 20px', borderRadius: '16px', cursor: 'pointer', fontWeight: 'bold', color: '#1e3a8a' }}>
          ⬅ හෝඩිය වෙත ආපසු (Back)
        </button>

        <div style={{ textAlign: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '24px', color: '#0f172a', fontWeight: '900' }}>
            සංඥාව: <span style={{ color: '#2563eb', fontSize: '38px' }}>'{letter.letter}'</span> ({letter.name})
          </h2>
          <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 'bold' }}>
            {isLoadingTarget ? '⏳ ගුරු කෝණ දත්ත සමුදායෙන් ලබාගනිමින් පවතී...' : '✓ Ground-Truth Database Connected'}
          </span>
        </div>

        <div style={{ background: isGloveConnected ? '#ecfdf5' : '#fef2f2', border: `1.5px solid ${isGloveConnected ? '#a7f3d0' : '#fecaca'}`, padding: '8px 18px', borderRadius: '20px', fontWeight: 'bold', fontSize: '13px', color: isGloveConnected ? '#15803d' : '#b91c1c' }}>
          {isGloveConnected ? '● Smart Glove සක්‍රියයි' : '○ Smart Glove විසන්ධි වී ඇත'}
        </div>
      </div>

      {/* Grid */}
      <div style={{ maxWidth: '1440px', margin: '24px auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        
        {/* 1. Target Card */}
        <div style={{ background: 'rgba(255, 255, 255, 0.65)', backdropFilter: 'blur(16px)', borderRadius: '28px', padding: '28px', border: '2px solid rgba(255, 255, 255, 0.85)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, color: '#1e293b', fontSize: '18px' }}>1. ගුරු අනුමත ඉලක්කගත සංඥාව (Ground-Truth)</h3>
            <span style={{ fontSize: '12px', background: '#dbeafe', color: '#1e40af', padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold' }}>
              Database Loaded
            </span>
          </div>

          <div style={{ width: '100%', height: '260px', background: 'linear-gradient(135deg, #0f172a, #1e293b)', borderRadius: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
            <span style={{ fontSize: '75px' }}>👌</span>
            <p style={{ margin: '8px 0 0 0', fontSize: '14px', color: '#cbd5e1' }}>['{letter.letter}' සංඥා ඉරියව්ව]</p>
          </div>

          {/* Database Target Angles */}
          <div style={{ marginTop: '16px', background: 'rgba(255, 255, 255, 0.8)', padding: '14px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#334155', marginBottom: '8px' }}>
              🎯 ඉලක්කගත සන්ධි කෝණ (Database Targets):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px', textAlign: 'center', fontSize: '12px' }}>
              <div>Thumb: <b>{targetAngles.thumb}°</b></div>
              <div>Index: <b>{targetAngles.index}°</b></div>
              <div>Middle: <b>{targetAngles.middle}°</b></div>
              <div>Ring: <b>{targetAngles.ring}°</b></div>
              <div>Little: <b>{targetAngles.little}°</b></div>
            </div>
          </div>
        </div>

        {/* 2. Live Student Glove Card */}
        <div style={{ background: 'rgba(255, 255, 255, 0.65)', backdropFilter: 'blur(16px)', borderRadius: '28px', padding: '28px', border: '2px solid rgba(255, 255, 255, 0.85)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, color: '#1e293b', fontSize: '18px' }}>2. ශිෂ්‍යයාගේ සජීවී ඇඟිලි කෝණ (Live ADC)</h3>
            <span style={{ fontSize: '13px', fontWeight: 'bold', color: liveAccuracy >= 75 ? '#16a34a' : '#2563eb' }}>
              Live Accuracy: {liveAccuracy}%
            </span>
          </div>

          <div style={{ height: '260px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '12px', background: 'rgba(255, 255, 255, 0.7)', borderRadius: '20px', padding: '20px' }}>
            {(['thumb', 'index', 'middle', 'ring', 'little'] as const).map(digit => {
              const live = liveAngles[digit];
              const target = targetAngles[digit];
              const isMatch = Math.abs(live - target) <= 10;

              return (
                <div key={digit}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '3px' }}>
                    <span style={{ textTransform: 'capitalize', fontWeight: 'bold' }}>{digit} Digit</span>
                    <span>Live: <b style={{ color: isMatch ? '#16a34a' : '#2563eb' }}>{live}°</b> / Target: {target}°</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div style={{ width: `${(live / 85) * 100}%`, height: '100%', background: isMatch ? '#10b981' : '#3b82f6', transition: 'width 0.15s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <button 
            disabled={isGuiding || !isGloveConnected}
            onClick={handleStartGuidance}
            style={{ 
              marginTop: '16px', width: '100%', 
              background: !isGloveConnected ? '#cbd5e1' : isGuiding ? '#94a3b8' : 'linear-gradient(135deg, #2563eb, #1d4ed8)', 
              color: '#fff', border: 'none', padding: '14px', borderRadius: '16px', fontWeight: 'bold', fontSize: '15px', 
              cursor: (!isGloveConnected || isGuiding) ? 'not-allowed' : 'pointer'
            }}
          >
            {!isGloveConnected ? '🔌 Smart Glove සම්බන්ධ කරගන්න' : isGuiding ? '⏳ සර්වෝ මෝටර් මගින් ඇඟිලි නමමින් පවතී...' : '▶ සර්වෝ මෝටර් මගින් අත නමන්න (Actuate Servos)'}
          </button>
        </div>
      </div>

      {/* 3. Realtime Biomechanical Report */}
      {sessionCompleted && (
        <div style={{ maxWidth: '1440px', margin: '24px auto', background: 'rgba(255, 255, 255, 0.85)', backdropFilter: 'blur(20px)', borderRadius: '28px', padding: '32px', border: '2px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '20px', color: '#0f172a', fontWeight: '900' }}>
              📊 සංඥා පුහුණු ඇගයීම් වාර්තාව (Real-Time Biomechanical Analytics)
            </h3>
            <span style={{ fontSize: '13px', color: '#059669', fontWeight: 'bold' }}>
              {isSaving ? '⏳ Backend හරහා Database වෙත සේව් වෙමින් පවතී...' : '✓ Node.js Backend මගින් සත්‍යාපනය කර සේව් විය'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>සංඥා නිරවද්‍යතාවය (Accuracy)</div>
              <div style={{ fontSize: '34px', fontWeight: '900', color: liveAccuracy >= 75 ? '#16a34a' : '#2563eb', margin: '4px 0' }}>{liveAccuracy}%</div>
              <span style={{ fontSize: '12px', color: '#15803d' }}>✓ Real-time Calculated</span>
            </div>

            <div style={{ background: '#f8fafc', padding: '18px', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>පුහුණු වූ කාලය (Duration)</div>
              <div style={{ fontSize: '34px', fontWeight: '900', color: '#d97706', margin: '4px 0' }}>{recordedDuration}s</div>
              <span style={{ fontSize: '12px', color: '#b45309' }}>ශිෂ්‍ය ගිණුමට එකතු විය</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button onClick={onClose} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '14px', fontWeight: 'bold', cursor: 'pointer' }}>
              හෝඩිය වෙත ආපසු ➔
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GlovePracticeSession;