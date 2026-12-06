import React, { useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";
import { HomeLanguageProvider } from "./HomeLanguage";

export default function LoginPage() {
  return (
    <HomeLanguageProvider>
      <LoginContent />
    </HomeLanguageProvider>
  );
}

function LoginContent() {
  const [role, setRole] = useState<"student" | "teacher" | "parent" | "admin">("student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("http://localhost:5000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, identifier, password }),
      });

      const data = await res.json();
      if (data.success) {
        localStorage.setItem("user", JSON.stringify(data.user));
        if (data.token) localStorage.setItem("token", data.token);

        if (data.user.role === "student") {
          window.location.href = "/student-dashboard";
        } else if (data.user.role === "teacher") {
          window.location.href = "/teacher-dashboard";
        } else if (data.user.role === "parent") {
          window.location.href = "/parent-dashboard";
        } else if (data.user.role === "admin") {
          if (data.user.module === "gaze-interaction") window.location.href = "/admin/gaze";
          else if (data.user.module === "hand-assessment") window.location.href = "/admin/hand";
          else if (data.user.module === "smart-glove") window.location.href = "/admin/glove";
          else if (data.user.module === "tutor-analytics") window.location.href = "/admin/tutor";
        }
      } else {
        alert(data.message);
      }
    } catch {
      alert("Login අසාර්ථක විය. Backend Server එක ක්‍රියාත්මක දැයි බලන්න.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", minHeight: "100vh", overflowX: "hidden" }}>
      {/* Background Video */}
      <video
        autoPlay loop muted playsInline
        style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", objectFit: "cover", zIndex: -2 }}
      >
        <source src="/login-bg-video.mp4" type="video/mp4" />
      </video>

      {/* Darker/Soft Overlay for Better Contrast */}
      <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(15, 23, 42, 0.35)", backdropFilter: "blur(4px)", zIndex: -1 }} />

      <Header />

      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 16px", zIndex: 1 }}>
        <div style={{
          maxWidth: "440px", 
          width: "100%", 
          background: "rgba(255, 255, 255, 0.88)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderRadius: "28px", 
          padding: "40px 32px",
          boxShadow: "0 25px 50px rgba(0, 0, 0, 0.2)", 
          border: "1.5px solid rgba(255, 255, 255, 0.8)", 
          textAlign: "center"
        }}>
          <div style={{ 
            width: "64px", height: "64px", background: "linear-gradient(135deg, #2563eb, #1e40af)", 
            borderRadius: "20px", display: "flex", alignItems: "center", justifyContent: "center", 
            margin: "0 auto 16px", boxShadow: "0 10px 20px rgba(37, 99, 235, 0.3)", fontSize: "28px" 
          }}>
            🔐
          </div>

          <h2 style={{ fontSize: "24px", color: "#1e3a8a", fontWeight: "900", margin: "0.4px 0 6px" }}>
            පද්ධතියට ඇතුල් වන්න
          </h2>
          <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "24px" }}>
            ඔබේ භූමිකාව (Role) තෝරා විස්තර ඇතුළත් කරන්න
          </p>

          {/* Modern Role Switcher */}
          <div style={{ display: "flex", background: "#e2e8f0", padding: "5px", borderRadius: "16px", marginBottom: "24px" }}>
            {(["student", "teacher", "parent", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                style={{
                  flex: 1, 
                  padding: "10px 4px", 
                  borderRadius: "12px", 
                  border: "none",
                  background: role === r ? "#2563eb" : "transparent",
                  color: role === r ? "#fff" : "#475569", 
                  fontWeight: "700", 
                  cursor: "pointer", 
                  fontSize: "11px", // 텍ස්ට් එක දිග වැඩි නිසා font-size එක 11px ලෙස තැබීමෙන් එක ළඟට මනාව පෙන්වයි
                  transition: "all 0.2s ease",
                  boxShadow: role === r ? "0 4px 12px rgba(37, 99, 235, 0.3)" : "none"
                }}
              >
                {r === "student" ? "👦 ශිෂ්‍යයා" : r === "teacher" ? "👩‍🏫 ගුරුවරයා" : r === "parent" ? "👨‍👩‍👦 දෙමාපියන්" : "🛠️ Admin"}
              </button>
            ))}
          </div>

          <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "16px", textAlign: "left" }}>
            <div>
              <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                {role === "student" ? "ශිෂ්‍ය ID හෝ නම:" : role === "admin" ? "Module Admin Email:" : "විද්‍යුත් තැපෑල (Email):"}
              </label>
              <input
                type={role === "student" ? "text" : "email"}
                required
                placeholder={role === "student" ? "උදා: STU-2026-1001" : role === "admin" ? "glove@admin.lk" : "teacher@school.lk"}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                style={{ 
                  width: "100%", padding: "14px 16px", borderRadius: "14px", 
                  border: "1.5px solid #cbd5e1", boxSizing: "border-box", background: "#f8fafc",
                  fontSize: "14px", color: "#1e293b", outline: "none", transition: "border-color 0.2s"
                }}
                onFocus={(e) => e.target.style.borderColor = "#2563eb"}
                onBlur={(e) => e.target.style.borderColor = "#cbd5e1"}
              />
              {role === "student" && (
                <span style={{ fontSize: "11px", color: "#64748b", marginTop: "5px", display: "block" }}>
                  💡 ID එක අමතක නම් ඔබේ නම ඇතුළත් කර Login විය හැක.
                </span>
              )}
            </div>

            {role !== "student" && (
              <div>
                <label style={{ fontSize: "12px", fontWeight: "700", color: "#475569", display: "block", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  මුරපදය (Password):
                </label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ 
                    width: "100%", padding: "14px 16px", borderRadius: "14px", 
                    border: "1.5px solid #cbd5e1", boxSizing: "border-box", background: "#f8fafc",
                    fontSize: "14px", color: "#1e293b", outline: "none"
                  }}
                  onFocus={(e) => e.target.style.borderColor = "#2563eb"}
                  onBlur={(e) => e.target.style.borderColor = "#cbd5e1"}
                />
              </div>
            )}

            <button
              type="submit" disabled={loading}
              style={{
                marginTop: "8px", width: "100%", background: "linear-gradient(135deg, #2563eb, #1d4ed8)", color: "#ffffff",
                border: "none", padding: "14px", borderRadius: "14px", fontWeight: "bold", fontSize: "15px", cursor: "pointer",
                boxShadow: "0 8px 20px rgba(37, 99, 235, 0.35)", transition: "transform 0.1s ease"
              }}
            >
              {loading ? "ඇතුල් වෙමින් පවතී..." : "ඇතුල් වන්න ➔"}
            </button>
          </form>

          <p style={{ fontSize: "13px", color: "#64748b", marginTop: "22px" }}>
            ගිණුමක් නැද්ද? <a href="/register" style={{ color: "#2563eb", fontWeight: "bold", textDecoration: "none" }}>ලියාපදිංචි වන්න</a>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}