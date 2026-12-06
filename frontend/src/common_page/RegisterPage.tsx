import React, { useState, useEffect } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";
import { HomeLanguageProvider } from "./HomeLanguage";

interface School {
  school_code: string;
  school_name: string;
  district: string;
}

export default function RegisterPage() {
  return (
    <HomeLanguageProvider>
      <RegisterContent />
    </HomeLanguageProvider>
  );
}

function RegisterContent() {
  const [role, setRole] = useState<"student" | "teacher" | "parent">("student");
  const [schools, setSchools] = useState<School[]>([]);

  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [schoolCode, setSchoolCode] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [studentUniqueId, setStudentUniqueId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [registeredStudentId, setRegisteredStudentId] = useState<string | null>(null);

  useEffect(() => {
    fetch("http://localhost:5000/api/auth/schools")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.schools)) {
          setSchools(data.schools);
          if (data.schools.length > 0) setSchoolCode(data.schools[0].school_code);
        }
      })
      .catch((err) => console.error("Error loading schools:", err));
  }, []);

  const handleSendOTP = async () => {
    if (!email) return alert("කරුණාකර ඊමේල් ලිපිනය ඇතුළත් කරන්න!");
    setLoading(true);
    try {
      const res = await fetch("http://localhost:5000/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) {
        setOtpSent(true);
        // 🌟 Viva එකේදී පහසු වීමට Backend එකෙන් එන OTP එක Alert එකෙන්ම පෙන්වමු!
        alert(`✅ OTP කේතය සාර්ථකව යවන ලදී!\n(මෙම Test එක සඳහා ඔබගේ OTP එක: ${data.otp || "Terminal එක බලන්න"})`);
      } else {
        alert(data.message);
      }
    } catch {
      alert("OTP යැවීමට නොහැකි විය.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (role !== "student" && password !== confirmPassword) {
      return alert("මුරපද (Passwords) නොගැලපේ!");
    }

    setLoading(true);
    try {
      const res = await fetch("http://localhost:5000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          age,
          schoolCode,
          email,
          mobile,
          studentUniqueId,
          password,
          otp,
        }),
      });

      const data = await res.json();
      if (data.success) {
        if (role === "student") {
          setRegisteredStudentId(data.user.unique_id);
        } else {
          alert(data.message);
          window.location.href = "/login";
        }
      } else {
        alert(data.message);
      }
    } catch {
      alert("Registration අසාර්ථක විය.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", minHeight: "100vh", overflowX: "hidden" }}>
      <video
        autoPlay loop muted playsInline
        style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", objectFit: "cover", zIndex: -2 }}
      >
        <source src="/login-bg-video.mp4" type="video/mp4" />
      </video>

      <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(255, 255, 255, 0.35)", zIndex: -1 }} />

      <Header />

      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 16px", zIndex: 1 }}>
        <div style={{
          maxWidth: "480px", width: "100%", background: "rgba(255, 255, 255, 0.92)",
          backdropFilter: "blur(16px)", borderRadius: "24px", padding: "36px 30px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.08)", border: "1.5px solid rgba(255, 255, 255, 0.9)", textAlign: "center"
        }}>
          
          {registeredStudentId ? (
            <div>
              <span style={{ fontSize: "50px" }}>🎉</span>
              <h2 style={{ fontSize: "22px", color: "#16a34a", fontWeight: "900", margin: "10px 0" }}>
                ශිෂ්‍ය ගිණුම සාර්ථකයි!
              </h2>
              <p style={{ fontSize: "14px", color: "#334155", margin: "10px 0" }}>
                ඔබගේ පද්ධති හැඳුනුම්පත (Unique Student ID) පහත දැක්වේ. කරුණාකර මෙය **මතක තබා ගන්න** හෝ **ඡායාරූපයක් ලබා ගන්න**:
              </p>
              
              <div style={{
                background: "#eff6ff", border: "2px dashed #2563eb", padding: "16px",
                borderRadius: "12px", fontSize: "24px", fontWeight: "bold", color: "#1e3a8a",
                letterSpacing: "2px", margin: "20px 0"
              }}>
                {registeredStudentId}
              </div>

              <a
                href="/login"
                style={{
                  display: "block", textDecoration: "none", background: "#2563eb", color: "#fff",
                  padding: "12px", borderRadius: "12px", fontWeight: "bold", fontSize: "15px"
                }}
              >
                දැන් ඇතුල් වන්න (Login) ➔
              </a>
            </div>
          ) : (
            <>
              <span style={{ fontSize: "38px" }}>✨</span>
              <h2 style={{ fontSize: "22px", color: "#1e3a8a", fontWeight: "900", margin: "8px 0" }}>
                නව ගිණුමක් සාදන්න
              </h2>

              <div style={{ display: "flex", background: "rgba(241, 245, 249, 0.85)", padding: "4px", borderRadius: "14px", margin: "20px 0" }}>
                {(["student", "teacher", "parent"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    style={{
                      flex: 1, padding: "8px", borderRadius: "10px", border: "none",
                      background: role === r ? "#2563eb" : "transparent",
                      color: role === r ? "#fff" : "#64748b", fontWeight: "bold", cursor: "pointer", fontSize: "12px"
                    }}
                  >
                    {r === "student" ? "👦 ශිෂ්‍යයා" : r === "teacher" ? "👩‍🏫 ගුරුවරයා" : "👨‍👩‍👦 දෙමාපියන්"}
                  </button>
                ))}
              </div>

              <form onSubmit={handleRegister} style={{ display: "flex", flexDirection: "column", gap: "12px", textAlign: "left" }}>
                <div>
                  <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>සම්පූර්ණ නම:</label>
                  <input
                    type="text" required placeholder="උදා: කවිසා වික්‍රමසිංහ"
                    value={fullName} onChange={(e) => setFullName(e.target.value)}
                    style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                  />
                </div>

                {role === "student" && (
                  <>
                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>වයස:</label>
                      <input
                        type="number" required placeholder="උදා: 10"
                        value={age} onChange={(e) => setAge(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>විශේෂ පාසල (School):</label>
                      <select
                        value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                      >
                        {schools.map((s) => (
                          <option key={s.school_code} value={s.school_code}>
                            {s.school_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {role === "teacher" && (
                  <div>
                    <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>ඔබ උගන්වන විශේෂ පාසල:</label>
                    <select
                      value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)}
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                    >
                      {schools.map((s) => (
                        <option key={s.school_code} value={s.school_code}>
                          {s.school_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {role === "parent" && (
                  <div>
                    <label style={{ fontSize: "13px", fontWeight: "bold", color: "#1e3a8a" }}>දරුවාගේ Unique Student ID එක (අනිවාර්යයි):</label>
                    <input
                      type="text" required placeholder="උදා: STU-2026-1001"
                      value={studentUniqueId} onChange={(e) => setStudentUniqueId(e.target.value)}
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "2px solid #2563eb", background: "#eff6ff", boxSizing: "border-box" }}
                    />
                  </div>
                )}

                {role !== "student" && (
                  <>
                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>විද්‍යුත් තැපෑල (Email):</label>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <input
                          type="email" required placeholder="teacher@school.lk"
                          value={email} onChange={(e) => setEmail(e.target.value)}
                          style={{ flex: 1, padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                        />
                        <button
                          type="button" onClick={handleSendOTP} disabled={loading}
                          style={{ background: "#2563eb", color: "#fff", border: "none", padding: "0 14px", borderRadius: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "bold", whiteSpace: "nowrap" }}
                        >
                          {otpSent ? "නැවත එවන්න" : "OTP ගන්න"}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#16a34a" }}>ඊමේල් එකට ලැබුණු OTP අංකය:</label>
                      <input
                        type="text" required placeholder="ඉලක්කම් 6ක OTP කේතය"
                        value={otp} onChange={(e) => setOtp(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #16a34a", background: "#fff", letterSpacing: "3px", textAlign: "center", fontWeight: "bold", boxSizing: "border-box" }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>දුරකථන අංකය:</label>
                      <input
                        type="tel" placeholder="07XXXXXXXX"
                        value={mobile} onChange={(e) => setMobile(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>මුරපදය (Password):</label>
                      <input
                        type="password" required placeholder="••••••••"
                        value={password} onChange={(e) => setPassword(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: "13px", fontWeight: "bold", color: "#334155" }}>මුරපදය තහවුරු කරන්න:</label>
                      <input
                        type="password" required placeholder="••••••••"
                        value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                        style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", background: "#fff", boxSizing: "border-box" }}
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit" disabled={loading}
                  style={{
                    marginTop: "12px", width: "100%", background: "#10b981", color: "#ffffff",
                    border: "none", padding: "12px", borderRadius: "12px", fontWeight: "bold", fontSize: "15px", cursor: "pointer",
                    boxShadow: "0 6px 16px rgba(16, 185, 129, 0.3)"
                  }}
                >
                  {loading ? "ක්‍රියාත්මක වෙමින් පවතී..." : "ලියාපදිංචි වන්න ➔"}
                </button>
              </form>

              <p style={{ fontSize: "13px", color: "#64748b", marginTop: "18px" }}>
                දැනටමත් ගිණුමක් තිබේද? <a href="/login" style={{ color: "#2563eb", fontWeight: "bold", textDecoration: "none" }}>ඇතුල් වන්න</a>
              </p>
            </>
          )}

        </div>
      </main>
      <Footer />
    </div>
  );
}