import { useState, useEffect } from "react";
import { homeTranslations } from "../common_page/homeTranslations";
import { useHomeLanguage } from "../common_page/HomeLanguage";

type HeaderProps = {
  studentProfile?: boolean;
  teacherProfile?: boolean;
};

export default function Header({ studentProfile = false, teacherProfile = false }: HeaderProps) {
  const isProfileNavbar = studentProfile || teacherProfile;
  const { language, setLanguage } = useHomeLanguage();
  const homeLabels = homeTranslations[language].navbar;
  const currentPath = window.location.pathname;

  // 🌟 User Login State එක සඳහා
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    window.location.href = "/login";
  };

  const getProfileLink = () => {
    if (!user) return "/login";
    if (user.role === "student") return "/student-dashboard";
    if (user.role === "teacher") return "/teacher-dashboard";
    if (user.role === "parent") return "/parent-dashboard";
    return "/dashboard";
  };

  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 42px",
        background: "rgba(255, 255, 255, 0.98)",
        borderBottom: "1.5px solid #e2e8f0",
        position: "sticky",
        top: 0,
        zIndex: 5000,
        fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif"
      }}
    >
      {/* 1. Logo & Brand */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px", cursor: "pointer" }} onClick={() => window.location.href = "/"}>
        <img src="/logo.png" alt="OmniSign SL" style={{ height: "46px" }} onError={(e) => (e.currentTarget.style.display = "none")} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: "22px", fontWeight: "900", color: "#1e3a8a", lineHeight: 1.1 }}>OmniSign SL</span>
          <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "bold" }}>{homeLabels.tagline}</span>
        </div>
      </div>

      {/* 2. Middle Navigation Links */}
      <nav style={{ display: "flex", alignItems: "center", gap: "22px" }}>
        <a
          href="/"
          style={{
            background: currentPath === "/" ? "#2563eb" : "transparent",
            color: currentPath === "/" ? "#ffffff" : "#334155",
            padding: "8px 22px",
            borderRadius: "22px",
            fontWeight: "800",
            fontSize: "14px",
            textDecoration: "none",
            boxShadow: currentPath === "/" ? "0 4px 12px rgba(37, 99, 235, 0.3)" : "none"
          }}
        >
          {homeLabels.home}
        </a>

        <a
          href="/about"
          style={{
            background: currentPath === "/about" ? "#2563eb" : "transparent",
            color: currentPath === "/about" ? "#ffffff" : "#334155",
            padding: "8px 22px",
            borderRadius: "22px",
            fontWeight: "800",
            fontSize: "14px",
            textDecoration: "none",
            boxShadow: currentPath === "/about" ? "0 4px 12px rgba(37, 99, 235, 0.3)" : "none"
          }}
        >
          {homeLabels.about}
        </a>

        <a href="/dashboard" style={{ textDecoration: "none", color: "#334155", fontWeight: "800", fontSize: "14px" }}>
          {homeLabels.courses}
        </a>

        <a href="/glove-setup" style={{ textDecoration: "none", color: "#334155", fontWeight: "800", fontSize: "14px" }}>
          ගුරුවරුන් සඳහා
        </a>
      </nav>

      {/* 3. Right Side: Language Toggle + Profile + Login/Logout */}
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        {/* සිං / EN Toggle */}
        <div style={{ display: "flex", alignItems: "center", background: "#f1f5f9", borderRadius: "18px", padding: "4px 10px" }}>
          <button
            type="button"
            style={{ border: "none", background: "none", fontWeight: "bold", cursor: "pointer", color: language === "si" ? "#2563eb" : "#64748b", fontSize: "13px" }}
            onClick={() => setLanguage("si")}
          >
            සිං
          </button>
          <span style={{ color: "#cbd5e1", margin: "0 4px" }}>/</span>
          <button
            type="button"
            style={{ border: "none", background: "none", fontWeight: "bold", cursor: "pointer", color: language === "en" ? "#2563eb" : "#64748b", fontSize: "13px" }}
            onClick={() => setLanguage("en")}
          >
            EN
          </button>
        </div>

        {/* 🌟 4. Dynamic User State (Login වී ඇත්නම් Profile & Logout, නැත්නම් Login Button) */}
        {user ? (
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {/* Profile Link with Icon */}
            <a
              href={getProfileLink()}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                textDecoration: "none",
                background: "#f8fafc",
                padding: "6px 14px",
                borderRadius: "20px",
                border: "1.5px solid #cbd5e1",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)"
              }}
            >
              <div style={{ width: "30px", height: "30px", borderRadius: "50%", background: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "15px" }}>
                👤
              </div>
              <div style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
                <span style={{ fontSize: "12px", fontWeight: "bold", color: "#1e3a8a", lineHeight: 1.2 }}>{user.full_name}</span>
                <span style={{ fontSize: "10px", color: "#64748b", textTransform: "uppercase", fontWeight: "bold" }}>{user.role}</span>
              </div>
            </a>

            {/* Logout Button */}
            <button
              type="button"
              onClick={handleLogout}
              style={{
                background: "#fee2e2",
                color: "#dc2626",
                border: "none",
                padding: "8px 14px",
                borderRadius: "14px",
                fontWeight: "bold",
                fontSize: "12px",
                cursor: "pointer"
              }}
            >
              පිටවීම
            </button>
          </div>
        ) : (
          /* Login වී නැත්නම් පෙන්වන ඇතුල් වන්න බොත්තම */
          <a
            href="/login"
            style={{
              background: "#2563eb",
              color: "#ffffff",
              padding: "9px 22px",
              borderRadius: "22px",
              textDecoration: "none",
              fontWeight: "800",
              fontSize: "14px",
              boxShadow: "0 4px 14px rgba(37, 99, 235, 0.35)",
              display: "flex",
              alignItems: "center",
              gap: "6px"
            }}
          >
            {homeLabels.login}
          </a>
        )}
      </div>
    </header>
  );
}