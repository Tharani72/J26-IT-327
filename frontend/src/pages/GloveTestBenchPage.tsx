import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../services/supabase';

interface Props {
  onBack: () => void;
}

export default function GloveTestBenchPage({ onBack }: Props) {
  const [angles, setAngles] = useState({ thumb: 0, index: 0, middle: 0, ring: 0, little: 0 });
  const [isGloveConnected, setIsGloveConnected] = useState(false);
  const [dbStatus, setDbStatus] = useState<string | null>(null);
  const [isTestingDb, setIsTestingDb] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // 1. WebSocket Init
  useEffect(() => {
    try {
      const ws = new WebSocket('ws://localhost:81');
      wsRef.current = ws;
      ws.onopen = () => setIsGloveConnected(true);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.angles) setIsGloveConnected(true);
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

  // 2. Real Hardware Actuation on Slider Change
  const handleServoChange = (digit: 'thumb' | 'index' | 'middle' | 'ring' | 'little', val: number) => {
    setAngles(prev => ({ ...prev, [digit]: val }));
    
    // Send Realtime PWM Packet to ESP32
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        action: "SET_SERVO",
        finger: digit,
        angle: val
      }));
    }
  };

  // 3. Real Supabase Database Health Test
  const handleTestDatabase = async () => {
    setIsTestingDb(true);
    setDbStatus("සම්බන්ධතාවය පරීක්ෂා වෙමින් පවතී...");

    try {
      const startTime = Date.now();
      const { data, count, error } = await supabase
        .from('sign_reference_angles')
        .select('*', { count: 'exact', head: true });

      const latency = Date.now() - startTime;

      if (error) {
        setDbStatus(`❌ Database Error: ${error.message}`);
      } else {
        setDbStatus(`✅ සාර්ථකයි! Supabase Cloud සම්බන්ධතාවය සක්‍රියයි. (Latency: ${latency}ms, Saved Records: ${count || 0})`);
      }
    } catch (err: any) {
      setDbStatus(`❌ Connection Failed: ${err.message}`);
    } finally {
      setIsTestingDb(false);
    }
  };

  return (
    <div style={{ maxWidth: '1400px', width: '92%', margin: '24px auto', padding: '0 12px', fontFamily: 'Arial, sans-serif' }}>
      
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <button onClick={onBack} style={{ background: '#fff', border: '1.5px solid #cbd5e1', padding: '10px 20px', borderRadius: '16px', color: '#1e3a8a', fontWeight: 'bold', cursor: 'pointer' }}>
          ← හෝඩිය වෙත ආපසු (Back)
        </button>

        <button 
          onClick={() => {
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ action: "EMERGENCY_KILL" }));
            }
            alert("🚨 Emergency Kill-Switch Activated! All servos disengaged.");
          }}
          style={{ background: 'linear-gradient(135deg, #ef4444, #dc2626)', border: 'none', padding: '10px 22px', borderRadius: '16px', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}
        >
          🚨 Emergency Kill-Switch (හදිසි නැවතුම)
        </button>
      </div>

      {/* Main Container */}
      <div style={{ background: 'rgba(255, 255, 255, 0.7)', backdropFilter: 'blur(16px)', borderRadius: '28px', padding: '36px', border: '2px solid rgba(255, 255, 255, 0.85)' }}>
        <h2 style={{ fontSize: '26px', color: '#0f172a', fontWeight: '900', margin: '0 0 4px 0' }}>
          🛠️ Component 02: Hardware Test Bench & Diagnostics
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px', margin: '0 0 24px 0' }}>
          Status: <b style={{ color: isGloveConnected ? '#16a34a' : '#dc2626' }}>{isGloveConnected ? '● ESP32 Hardware Live (Port 81)' : '○ Hardware Offline'}</b>
        </p>

        {/* Database Box */}
        <div style={{ background: 'rgba(255, 255, 255, 0.7)', border: '1.5px solid #e2e8f0', borderRadius: '20px', padding: '20px 24px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
            <div>
              <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', color: '#1e293b' }}>☁️ Supabase Cloud Database සජීවී පරීක්ෂාව</h4>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Glove Reference සහ Progress Tables පරික්ෂා කරන්න.</p>
            </div>
            <button 
              disabled={isTestingDb}
              onClick={handleTestDatabase}
              style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '12px 22px', borderRadius: '14px', fontWeight: 'bold', cursor: isTestingDb ? 'not-allowed' : 'pointer' }}
            >
              {isTestingDb ? '⏳ Testing...' : '▶ Test Database Connection'}
            </button>
          </div>
          {dbStatus && (
            <div style={{ marginTop: '14px', padding: '10px 14px', background: '#f8fafc', borderRadius: '10px', fontSize: '13px', fontWeight: 'bold' }}>
              {dbStatus}
            </div>
          )}
        </div>

        {/* 5 Servo Sliders */}
        <h3 style={{ fontSize: '18px', color: '#1e293b', fontWeight: '800', marginBottom: '16px' }}>
          2. සර්වෝ මෝටර් 5 පාලනය (Individual Servo Angle Actuation):
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '28px' }}>
          {(['thumb', 'index', 'middle', 'ring', 'little'] as const).map(digit => (
            <div key={digit} style={{ background: 'rgba(255, 255, 255, 0.7)', border: '1.5px solid rgba(255, 255, 255, 0.9)', borderRadius: '20px', padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <b style={{ color: '#0f172a', textTransform: 'capitalize' }}>{digit} Digit</b>
                <span style={{ color: '#2563eb', fontWeight: 'bold' }}>{angles[digit]}°</span>
              </div>
              <input 
                type="range" min="0" max="85" value={angles[digit]}
                onChange={(e) => handleServoChange(digit, Number(e.target.value))}
                style={{ width: '100%', cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
                <span>0° (Open)</span>
                <span>Max: 85° (Fist)</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}