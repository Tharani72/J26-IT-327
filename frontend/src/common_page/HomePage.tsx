import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";
import { HomeLanguageProvider, useHomeLanguage } from "./HomeLanguage";
import { homeTranslations } from "./homeTranslations";

export default function HomePage() {
  return (
    <HomeLanguageProvider>
      <HomePageContent />
    </HomeLanguageProvider>
  );
}

function HomePageContent() {
  const { language } = useHomeLanguage();
  const copy = homeTranslations[language];

  // 🎨 Card Background Images (.jpg ලෙස නිවැරදි කර පසුබිමට යොදා ඇත)
  // 🎨 පින්තූරයේ Transparency එක අඩු කර පැහැදිලිව පෙන්වන අලුත් Themes
  const cardThemes = [
    {
      icon: "🤟",
      badge: "Component 01 • 3D Vision",
      imageSrc: "/card-vision.jpg",
      badgeBg: "#dbeafe",
      badgeColor: "#1e40af",
      // 🟢 වම් පැත්තේ අකුරු වලට විතරක් පොඩි ආවරණයක් දී දකුණු පැත්තේ photo එක 100% ක්ම පැහැදිලි කර ඇත:
      overlay: "linear-gradient(90deg, rgba(240, 247, 255, 0.82) 0%, rgba(240, 247, 255, 0.35) 45%, rgba(240, 247, 255, 0) 65%)",
      borderColor: "#bfdbfe",
      hoverBorder: "#3b82f6",
      titleColor: "#1e3a8a",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#1e40af",
    },
    {
      icon: "🧤",
      badge: "Component 02 • Smart Glove",
      imageSrc: "/card-glove.jpg",
      badgeBg: "#dcfce7",
      badgeColor: "#15803d",
      overlay: "linear-gradient(90deg, rgba(240, 253, 244, 0.82) 0%, rgba(240, 253, 244, 0.35) 45%, rgba(240, 253, 244, 0) 65%)",
      borderColor: "#86efac",
      hoverBorder: "#10b981",
      titleColor: "#065f46",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#15803d",
    },
    {
      icon: "👁️",
      badge: "Component 04 • Eye Gaze",
      imageSrc: "/card-gaze.jpg",
      badgeBg: "#f3e8ff",
      badgeColor: "#7e22ce",
      overlay: "linear-gradient(90deg, rgba(250, 245, 255, 0.82) 0%, rgba(250, 245, 255, 0.35) 45%, rgba(250, 245, 255, 0) 65%)",
      borderColor: "#d8b4fe",
      hoverBorder: "#a855f7",
      titleColor: "#581c87",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#7e22ce",
    },
    {
      icon: "🤖",
      badge: "Component 03 • AI Tutor",
      imageSrc: "/card-ai.jpg",
      badgeBg: "#ffedd5",
      badgeColor: "#c2410c",
      overlay: "linear-gradient(90deg, rgba(255, 247, 237, 0.82) 0%, rgba(255, 247, 237, 0.35) 45%, rgba(255, 247, 237, 0) 65%)",
      borderColor: "#fed7aa",
      hoverBorder: "#f97316",
      titleColor: "#7c2d12",
      tagBg: "rgba(255, 255, 255, 0.95)",
      tagColor: "#c2410c",
    },
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif", background: "#fcfdfe" }}>
      <Header />

      {/* 🌟 1. HERO BANNER (Full Background Video) */}
      <section style={{
        position: "relative",
        width: "100%",
        minHeight: "560px",
        height: "58vh",
        maxHeight: "680px",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        background: "#bae6fd"
      }}>
        <video
          autoPlay
          loop
          muted
          playsInline
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center right",
            zIndex: 1
          }}
        >
          <source src="/hero-video.mp4" type="video/mp4" />
        </video>

        {/* Soft Contrast Overlay */}
        <div style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          background: "linear-gradient(90deg, rgba(230, 242, 255, 0.88) 0%, rgba(230, 242, 255, 0.55) 40%, rgba(230, 242, 255, 0) 65%)",
          zIndex: 2,
          pointerEvents: "none"
        }} />

        {/* Hero Content */}
        <div style={{
          position: "relative",
          zIndex: 3,
          maxWidth: "1340px",
          width: "100%",
          margin: "0 auto",
          padding: "0 48px",
          boxSizing: "border-box"
        }}>
          <div style={{ maxWidth: "560px" }}>
            <div style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(255, 255, 255, 0.85)",
              backdropFilter: "blur(8px)",
              padding: "6px 18px",
              borderRadius: "24px",
              fontSize: "13px",
              fontWeight: "bold",
              color: "#1e40af",
              marginBottom: "16px",
              border: "1.5px solid rgba(255, 255, 255, 0.95)",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.08)"
            }}>
              <span>✨</span> ශ්‍රී ලාංකේය සංඥා භාෂා ඉගෙනුම් මැදිරිය
            </div>

            <h1 style={{
              fontSize: "56px",
              fontWeight: "900",
              color: "#1e3a8a",
              margin: "0 0 12px 0",
              letterSpacing: "-1.5px",
              lineHeight: 1.1
            }}>
              {copy.hero.heading}
            </h1>
            
            <p style={{
              fontSize: "30px",
              fontWeight: "900",
              color: "#1e40af",
              margin: "0 0 32px 0",
              lineHeight: "1.3"
            }}>
              {copy.hero.descriptionLines[0]} <br />
              <span style={{ color: "#0284c7" }}>{copy.hero.descriptionLines[1]}</span>
            </p>

            <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", alignItems: "center" }}>
              <a
                href="/dashboard"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "10px",
                  background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                  color: "#ffffff",
                  padding: "16px 36px",
                  borderRadius: "30px",
                  fontWeight: "900",
                  fontSize: "16px",
                  textDecoration: "none",
                  boxShadow: "0 10px 25px rgba(37, 99, 235, 0.35)",
                }}
              >
                <span>🧤</span> අකුරු ඉගෙන ගනිමු
              </a>

              <a
                href="/login"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: "rgba(255, 255, 255, 0.92)",
                  color: "#1e3a8a",
                  padding: "16px 28px",
                  borderRadius: "30px",
                  fontWeight: "800",
                  fontSize: "15px",
                  textDecoration: "none",
                  border: "2px solid rgba(255, 255, 255, 0.95)",
                  boxShadow: "0 6px 18px rgba(0, 0, 0, 0.05)"
                }}
              >
                ඇතුල් වන්න ➔
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 🌟 2. 2x2 FEATURE CARDS (පින්තූරය Background එකටම දමා ඇත) */}
      <section style={{
        maxWidth: "1340px",
        margin: "60px auto 80px",
        padding: "0 32px",
        width: "100%",
        boxSizing: "border-box"
      }}>
        
        {/* Section Heading */}
        <div style={{ textAlign: "center", marginBottom: "44px" }}>
          <span style={{
            fontSize: "13px",
            fontWeight: "800",
            color: "#2563eb",
            background: "#eff6ff",
            padding: "6px 18px",
            borderRadius: "20px",
            border: "1px solid #bfdbfe"
          }}>
            🎯 පර්යේෂණයේ ප්‍රධාන කුළුණු 4 (Core Pillars)
          </span>
          <h2 style={{ fontSize: "34px", fontWeight: "900", color: "#0f172a", margin: "14px 0 8px" }}>
            OmniSign SL බහු-ආකෘතික ඉගෙනුම් විශේෂාංග
          </h2>
          <p style={{ fontSize: "15px", color: "#64748b", margin: 0, fontWeight: "600" }}>
            ප්‍රාථමික දරුවන්ගේ සංඥා අධ්‍යාපනය වඩාත් ඵලදායී කිරීමට මුසු කළ උසස් තාක්ෂණයන්
          </p>
        </div>

        {/* 2x2 GRID (කාඩ්පතේ Background එකට Photo එක යෙදීම) */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))",
          gap: "28px"
        }}>
          {copy.showcase.features.map((feature: any, idx: number) => {
            const theme = cardThemes[idx];

            return (
              <div
                key={idx}
                style={{
                  // 🖼️ මෙන්න Background Image එක සහ Gradient එක එකට යෙදූ තැන:
                  backgroundImage: `${theme.overlay}, url("${theme.imageSrc}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center right",
                  backgroundRepeat: "no-repeat",
                  borderRadius: "28px",
                  padding: "34px 36px",
                  minHeight: "260px",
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
                  e.currentTarget.style.boxShadow = "0 18px 40px rgba(0, 0, 0, 0.1)";
                  e.currentTarget.style.borderColor = theme.hoverBorder;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "0 10px 30px rgba(0, 0, 0, 0.05), inset 0 2px 4px rgba(255, 255, 255, 0.9)";
                  e.currentTarget.style.borderColor = theme.borderColor;
                }}
              >
                {/* Content Area (වම් පසින් අකුරු පැහැදිලිව පෙනීමට) */}
                <div style={{ maxWidth: "62%" }}>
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

                {/* Highlight Tags */}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", zIndex: 2 }}>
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

              </div>
            );
          })}
        </div>
      </section>

      <Footer />
    </div>
  );
}