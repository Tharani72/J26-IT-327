import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function AboutPage() {
  const teamMembers = [
    {
      name: "W.G.T.H. Bandara",
      component: "Component 01",
      title: "3D Visual Hand Assessment",
      icon: "🤟",
      color: "#1e40af",
      bg: "#eff6ff",
      desc: "වෙබ් කැමරා දසුනෙන් අතේ සන්ධි 21ක් තත්‍ය කාලීනව (Real-time) හඳුනාගෙන ත්‍රිමාණව සංඥා ඉරියව්වල වැරදි නිවැරදි කිරීම."
    },
    {
      name: "H.M.S.A.B. Senevirathne",
      component: "Component 02",
      title: "Pediatric Smart Glove",
      icon: "🧤",
      color: "#059669",
      bg: "#f0fdf4",
      desc: "ළමා අත්වලට ගැළපෙන Flex Sensors සහ Servo Tendon යාන්ත්‍රණය මඟින් ඇඟිලි නිවැරදි සංඥාවට මෘදුව නවා පෙන්වීම (Physical Guidance)."
    },
    {
      name: "M.G.K.D. Bandara",
      component: "Component 03",
      title: "AI Tutor & Analytics",
      icon: "🤖",
      color: "#ea580c",
      bg: "#fff7ed",
      desc: "දරුවාගේ ප්‍රගතිය විශ්ලේෂණය කරමින් දුර්වල සංඥා හඳුනාගෙන පෞද්ගලීකරණය කළ අභ්‍යාස නිර්දේශ කිරීම."
    },
    {
      name: "H.M.L.P. Abayarathne",
      component: "Component 04",
      title: "Eye-Gaze Interaction",
      icon: "👁️",
      color: "#7c3aed",
      bg: "#faf5ff",
      desc: "Mouse භාවිතයෙන් තොරව දෑස් යොමු කර තබාගැනීමෙන් (Dwell Gaze) පද්ධතිය පාලනය කිරීමට පහසුකම් සැලසීම."
    }
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif", background: "#f8fafc" }}>
      <Header />

      <main style={{ maxWidth: "1240px", margin: "40px auto 70px", padding: "0 24px", width: "100%", boxSizing: "border-box" }}>
        
        {/* Banner */}
        <div style={{ textAlign: "center", marginBottom: "48px" }}>
          <span style={{ fontSize: "13px", fontWeight: "800", color: "#2563eb", background: "#eff6ff", padding: "6px 18px", borderRadius: "20px", border: "1px solid #bfdbfe" }}>
            ✨ SLIIT Final Year Research Project • J26-IT-327
          </span>
          <h1 style={{ fontSize: "40px", fontWeight: "900", color: "#0f172a", margin: "16px 0 12px" }}>
            OmniSign SL පිළිබඳ හැඳින්වීම
          </h1>
          <p style={{ fontSize: "16px", color: "#475569", maxWidth: "800px", margin: "0 auto", lineHeight: "1.6", fontWeight: "600" }}>
            ශ්‍රී ලංකාවේ ප්‍රාථමික ශ්‍රවණාබාධිත සිසුන් උදෙසා අක්ෂි බැල්ම (Gaze Tracking) සහ ස්මාර්ට් ග්ලවුස් (Smart Glove) මුසු කළ බහු-ආකෘතික සංඥා භාෂා ඉගෙනුම් පද්ධතිය.
          </p>
        </div>

        {/* 4 Pillars */}
        <h2 style={{ fontSize: "24px", fontWeight: "900", color: "#1e3a8a", marginBottom: "24px" }}>
          පර්යේෂණයේ ප්‍රධාන අංශ 4 සහ කණ්ඩායම
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: "24px", marginBottom: "50px" }}>
          {teamMembers.map((m, idx) => (
            <div key={idx} style={{ background: "#ffffff", borderRadius: "24px", padding: "28px", border: "1.5px solid #e2e8f0", boxShadow: "0 6px 18px rgba(0,0,0,0.03)" }}>
              <div style={{ fontSize: "36px", marginBottom: "12px" }}>{m.icon}</div>
              <span style={{ fontSize: "11px", fontWeight: "800", background: m.bg, color: m.color, padding: "4px 10px", borderRadius: "12px" }}>
                {m.component}
              </span>
              <h3 style={{ fontSize: "18px", fontWeight: "900", color: "#0f172a", margin: "10px 0 6px" }}>{m.title}</h3>
              <p style={{ fontSize: "13px", color: "#64748b", lineHeight: "1.6", minHeight: "75px" }}>{m.desc}</p>
              <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "12px", marginTop: "12px", fontSize: "13px", fontWeight: "bold", color: "#1e293b" }}>
                පර්යේෂක: {m.name}
              </div>
            </div>
          ))}
        </div>

        {/* Schools Section */}
        <div style={{ background: "#ffffff", borderRadius: "28px", padding: "36px", border: "1.5px solid #e2e8f0", boxShadow: "0 8px 24px rgba(0,0,0,0.03)" }}>
          <h2 style={{ fontSize: "22px", fontWeight: "900", color: "#0f172a", margin: "0 0 10px" }}>
            🏛️ අධ්‍යාපන අමාත්‍යාංශයේ සහයෝගීතාවය
          </h2>
          <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.6", margin: "0 0 20px" }}>
            මෙම පද්ධතිය ශ්‍රී ලංකා අධ්‍යාපන අමාත්‍යාංශයේ නොවිධිමත් සහ විශේෂ අධ්‍යාපන ශාඛාවේ (Non-formal & Special Education Branch) අනුමැතියට අනුව, රත්මලාන බිහිරි විද්‍යාලය, මාතර රෝහණ විශේෂ පාසල සහ ගම්පහ සුසිති සුවසෙත විශේෂ පාසල ඇසුරින් ඇගයීමට ලක්කෙරේ.
          </p>
        </div>

      </main>

      <Footer />
    </div>
  );
}