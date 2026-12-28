import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";
import { HomeLanguageProvider, useHomeLanguage } from "./HomeLanguage";
import { homeTranslations } from "./homeTranslations";

export default function StudentDashboard() {
  return (
    <HomeLanguageProvider>
      <StudentDashboardContent />
    </HomeLanguageProvider>
  );
}

function StudentDashboardContent() {
  const [user, setUser] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const { language } = useHomeLanguage();
  const copy = homeTranslations[language];

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "student") {
        window.location.href = "/login";
      } else {
        setUser(parsed);
      }
    } else {
      window.location.href = "/login";
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    window.location.href = "/login";
  };

  const handleCopyId = () => {
    if (user?.unique_id) {
      navigator.clipboard.writeText(user.unique_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // 🎨 Home Page එකේ Themes 4 + අදාළ Component Pages වලට යන Routes
  // ⚠️ ඔයාගේ App.tsx එකේ තියෙන නියම Route නම් මෙතන `route:` එකට දාන්න
  const cardThemes = [
    {
      icon: "🤟",
      badge: "Component 01 • 3D Vision",
      imageSrc: "/card-vision.jpg",
      route: "/student/3d-vision", // <-- Component 1 Route එක
      btnText: "පුහුණුව ආරම්භ කරන්න",
      badgeBg: "#dbeafe",
      badgeColor: "#1e40af",
      overlay: "linear-gradient(90deg, rgba(240, 247, 255, 0.85) 0%, rgba(240, 247, 255, 0.4) 45%, rgba(240, 247, 255, 0) 68%)",
      borderColor: "#bfdbfe",
      hoverBorder: "#3b82f6",
      titleColor: "#1e3a8a",
      btnBg: "#2563eb",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#1e40af",
    },
    {
      icon: "🧤",
      badge: "Component 02 • Smart Glove",
      imageSrc: "/card-glove.jpg",
      route: "/student/smart-glove", // <-- Component 2 Route එක
      btnText: "ග්ලව් ආධාරකයට පිවිසෙන්න",
      badgeBg: "#dcfce7",
      badgeColor: "#15803d",
      overlay: "linear-gradient(90deg, rgba(240, 253, 244, 0.85) 0%, rgba(240, 253, 244, 0.4) 45%, rgba(240, 253, 244, 0) 68%)",
      borderColor: "#86efac",
      hoverBorder: "#10b981",
      titleColor: "#065f46",
      btnBg: "#10b981",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#15803d",
    },
    {
      icon: "👁️",
      badge: "Component 04 • Eye Gaze",
      imageSrc: "/card-gaze.jpg",
      route: "/student/eye-gaze", // <-- Component 4 Route එක
      btnText: "අක්ෂි පරීක්ෂාවට පිවිසෙන්න",
      badgeBg: "#f3e8ff",
      badgeColor: "#7e22ce",
      overlay: "linear-gradient(90deg, rgba(250, 245, 255, 0.85) 0%, rgba(250, 245, 255, 0.4) 45%, rgba(250, 245, 255, 0) 68%)",
      borderColor: "#d8b4fe",
      hoverBorder: "#a855f7",
      titleColor: "#581c87",
      btnBg: "#9333ea",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#7e22ce",
    },
    {
      icon: "🤖",
      badge: "Component 03 • AI Tutor",
      imageSrc: "/card-ai.jpg",
      route: "/student/ai-tutor", // <-- Component 3 Route එක
      btnText: "AI ක්‍රීඩා වෙත පිවිසෙන්න",
      badgeBg: "#ffedd5",
      badgeColor: "#c2410c",
      overlay: "linear-gradient(90deg, rgba(255, 247, 237, 0.85) 0%, rgba(255, 247, 237, 0.4) 45%, rgba(255, 247, 237, 0) 68%)",
      borderColor: "#fed7aa",
      hoverBorder: "#f97316",
      titleColor: "#7c2d12",
      btnBg: "#ea580c",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#c2410c",
    },
  ];

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Quicksand', sans-serif", color: "#1e3a8a", fontWeight: "bold" }}>
        පූරණය වෙමින් පවතී...
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif", background: "#fcfdfe" }}>
      <Header />

      {/* 🌟 1. STUDENT WELCOME BANNER */}
      <section style={{
        position: "relative",
        width: "100%",
        padding: "44px 0",
        background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 50%, #e0f2fe 100%)",
        borderBottom: "2px solid #bfdbfe",
        overflow: "hidden"
      }}>
        <div style={{
          maxWidth: "1340px",
          margin: "0 auto",
          padding: "0 32px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "24px",
          boxSizing: "border-box"
        }}>
          {/* Left: Greeting */}
          <div style={{ maxWidth: "650px" }}>
            <div style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(255, 255, 255, 0.9)",
              padding: "6px 16px",
              borderRadius: "24px",
              fontSize: "13px",
              fontWeight: "800",
              color: "#1e40af",
              marginBottom: "14px",
              border: "1.5px solid #bfdbfe"
            }}>
              <span>🎓</span> ශිෂ්‍ය ඉගෙනුම් මැදිරිය (Student Portal)
            </div>

            <h1 style={{
              fontSize: "38px",
              fontWeight: "900",
              color: "#1e3a8a",
              margin: "0 0 10px 0",
              letterSpacing: "-0.8px",
              lineHeight: 1.2
            }}>
              ආයුබෝවන්, {user.full_name}! 👋
            </h1>

            <p style={{
              fontSize: "16px",
              fontWeight: "700",
              color: "#334155",
              margin: 0,
              lineHeight: 1.5
            }}>
              ඔබ කැමති ඉගෙනුම් අංශය පහතින් තෝරා අද දවසේ සංඥා භාෂා පුහුණුව ආරම්භ කරන්න.
            </p>
          </div>

          {/* Right: Student ID Card + Logout */}
          <div style={{
            background: "rgba(255, 255, 255, 0.92)",
            backdropFilter: "blur(12px)",
            padding: "20px 24px",
            borderRadius: "24px",
            border: "2px solid #ffffff",
            boxShadow: "0 12px 30px rgba(37, 99, 235, 0.1)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            minWidth: "280px"
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
              <span style={{ fontSize: "12px", fontWeight: "800", color: "#64748b", textTransform: "uppercase" }}>
                ශිෂ්‍ය හැඳුනුම්පත (ID)
              </span>
              <button
                onClick={handleLogout}
                style={{
                  background: "#fee2e2",
                  color: "#dc2626",
                  border: "none",
                  padding: "5px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "800",
                  cursor: "pointer"
                }}
              >
                පිටවන්න 🚪
              </button>
            </div>

            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#eff6ff",
              border: "2px dashed #3b82f6",
              padding: "10px 14px",
              borderRadius: "14px",
              gap: "10px"
            }}>
              <span style={{ fontSize: "18px", fontWeight: "900", color: "#1d4ed8", letterSpacing: "0.5px" }}>
                {user.unique_id}
              </span>
              <button
                onClick={handleCopyId}
                style={{
                  background: copied ? "#10b981" : "#2563eb",
                  color: "#fff",
                  border: "none",
                  padding: "6px 12px",
                  borderRadius: "10px",
                  fontSize: "12px",
                  fontWeight: "700",
                  cursor: "pointer",
                  transition: "background 0.2s"
                }}
              >
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </div>

            <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "600" }}>
              💡 දෙමාපියන්ට හෝ ගුරුවරුන්ට සම්බන්ධ වීමට මෙම ID එක ලබා දෙන්න.
            </span>
          </div>
        </div>
      </section>

      {/* 🌟 2. 2x2 CLICKABLE LEARNING MODULES (Home Page එකේ විදිහටම) */}
      <section style={{
        maxWidth: "1340px",
        margin: "50px auto 80px",
        padding: "0 32px",
        width: "100%",
        boxSizing: "border-box",
        flex: 1
      }}>
        {/* Section Heading */}
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <span style={{
            fontSize: "13px",
            fontWeight: "800",
            color: "#2563eb",
            background: "#eff6ff",
            padding: "6px 18px",
            borderRadius: "20px",
            border: "1px solid #bfdbfe"
          }}>
            🚀 ඔබේ ඉගෙනුම් අංශ 4 (Learning Modules)
          </span>
          <h2 style={{ fontSize: "32px", fontWeight: "900", color: "#0f172a", margin: "14px 0 8px" }}>
            පුහුණුව සඳහා අංශයක් තෝරන්න
          </h2>
          <p style={{ fontSize: "15px", color: "#64748b", margin: 0, fontWeight: "600" }}>
            පහත ඕනෑම කාඩ්පතක් මත Click කර අදාළ පාඩමට හෝ ක්‍රියාකාරකමට පිවිසෙන්න
          </p>
        </div>

        {/* 2x2 GRID */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 480px), 1fr))",
          gap: "28px"
        }}>
          {copy.showcase.features.map((feature: any, idx: number) => {
            const theme = cardThemes[idx];

            return (
              <div
                key={idx}
                role="button"
                tabIndex={0}
                onClick={() => { window.location.href = theme.route; }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    window.location.href = theme.route;
                  }
                }}
                style={{
                  backgroundImage: `${theme.overlay}, url("${theme.imageSrc}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center right",
                  backgroundRepeat: "no-repeat",
                  borderRadius: "28px",
                  padding: "34px 36px",
                  minHeight: "270px",
                  border: `2px solid ${theme.borderColor}`,
                  boxShadow: "0 10px 30px rgba(0, 0, 0, 0.05), inset 0 2px 4px rgba(255, 255, 255, 0.9)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  transition: "all 0.25s ease",
                  cursor: "pointer",
                  position: "relative",
                  overflow: "hidden"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-6px)";
                  e.currentTarget.style.boxShadow = "0 18px 40px rgba(0, 0, 0, 0.12)";
                  e.currentTarget.style.borderColor = theme.hoverBorder;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "0 10px 30px rgba(0, 0, 0, 0.05), inset 0 2px 4px rgba(255, 255, 255, 0.9)";
                  e.currentTarget.style.borderColor = theme.borderColor;
                }}
              >
                {/* Content Area */}
                <div style={{ maxWidth: "65%", zIndex: 2 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                    <span style={{ fontSize: "24px" }}>{theme.icon}</span>
                    <span style={{
                      fontSize: "12px",
                      fontWeight: "800",
                      background: theme.badgeBg,
                      color: theme.badgeColor,
                      padding: "4px 12px",
                      borderRadius: "14px",
                      boxShadow: "0 2px 6px rgba(0, 0, 0, 0.04)"
                    }}>
                      {theme.badge}
                    </span>
                  </div>

                  <h3 style={{
                    fontSize: "24px",
                    fontWeight: "900",
                    color: theme.titleColor,
                    margin: "0 0 10px 0",
                    letterSpacing: "-0.5px"
                  }}>
                    {feature.heading}
                  </h3>

                  <p style={{
                    fontSize: "14px",
                    color: "#334155",
                    lineHeight: "1.6",
                    margin: "0 0 18px 0",
                    fontWeight: "600"
                  }}>
                    {feature.description}
                  </p>
                </div>

                {/* Bottom Row: Highlight Tags + Action Button */}
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "12px",
                  zIndex: 2
                }}>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {feature.highlights.map((h: string, i: number) => (
                      <span
                        key={i}
                        style={{
                          fontSize: "12px",
                          fontWeight: "800",
                          background: theme.tagBg,
                          color: theme.tagColor,
                          padding: "6px 14px",
                          borderRadius: "12px",
                          border: `1.5px solid ${theme.borderColor}`,
                          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
                          backdropFilter: "blur(6px)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px"
                        }}
                      >
                        ✓ {h}
                      </span>
                    ))}
                  </div>

                  {/* Clickable Action Pill */}
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: theme.btnBg,
                    color: "#ffffff",
                    padding: "8px 18px",
                    borderRadius: "16px",
                    fontSize: "13px",
                    fontWeight: "800",
                    boxShadow: "0 6px 15px rgba(0, 0, 0, 0.12)"
                  }}>
                    {theme.btnText} ➔
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <Footer />
    </div>
  );
}