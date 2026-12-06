import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function PrivacyPolicyPage() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif", background: "#f8fafc" }}>
      <Header />

      <main style={{ maxWidth: "980px", margin: "40px auto 70px", padding: "0 24px", width: "100%", boxSizing: "border-box" }}>
        
        {/* Banner */}
        <div style={{ marginBottom: "36px" }}>
          <span style={{ fontSize: "12px", fontWeight: "800", color: "#059669", background: "#ecfdf5", padding: "6px 14px", borderRadius: "16px", border: "1px solid #a7f3d0" }}>
            🛡️ Research Ethics & Data Protection
          </span>
          <h1 style={{ fontSize: "36px", fontWeight: "900", color: "#0f172a", margin: "14px 0 8px" }}>
            දත්ත රහස්‍යතා සහ ආචාරධර්ම ප්‍රතිපත්තිය (Privacy Policy)
          </h1>
          <p style={{ fontSize: "14px", color: "#64748b" }}>
            අවසන් වරට යාවත්කාලීන කළේ: 2026 සැප්තැම්බර් • OmniSign SL Research Ethics Guidelines
          </p>
        </div>

        {/* Content Box */}
        <div style={{ background: "#ffffff", borderRadius: "28px", padding: "40px", border: "1.5px solid #e2e8f0", boxShadow: "0 8px 24px rgba(0,0,0,0.03)", display: "flex", flexDirection: "column", gap: "28px" }}>
          
          <section>
            <h2 style={{ fontSize: "18px", color: "#1e3a8a", fontWeight: "800", margin: "0 0 8px" }}>
              1. වීඩියෝ දත්ත ගබඩා නොකිරීම (Zero Raw Video Retention)
            </h2>
            <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.7", margin: 0 }}>
              OmniSign SL පද්ධතියේ 3D Visual Hand Assessment සහ Gaze Tracking සඳහා වෙබ් කැමරාව භාවිත වුවද, <b>කිසිදු අවස්ථාවක ශිෂ්‍යයාගේ මුහුණ හෝ සැබෑ වීඩියෝ දර්ශන පටිගත කිරීමක් හෝ Cloud Database වෙත යැවීමක් සිදු නොවේ</b>. සියලුම Landmark Coordinates ගණනය කිරීම් සිසුවාගේ පරිගණක බ්‍රවුසරය (Client-side) තුළදීම සිදුවී ක්ෂණිකව විනාශ වේ.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: "18px", color: "#1e3a8a", fontWeight: "800", margin: "0 0 8px" }}>
              2. ළමා දත්ත ආරක්ෂණය සහ නිර්නාමිකභාවය (Pseudonymization)
            </h2>
            <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.7", margin: 0 }}>
              ප්‍රාථමික දරුවන්ගේ පෞද්ගලිකත්වය උදෙසා කිසිදු උප්පැන්න සහතික විස්තර, ජාතික හැඳුනුම්පත් අංක හෝ ලිපිනයන් ලබා නොගනී. පද්ධතියේ ප්‍රගතිය වාර්තා කරනු ලබන්නේ <code>kavisa-01</code>, <code>std-02</code> වැනි නිර්නාමික හඳුනාගැනීමේ කේත (Pseudonymous IDs) මඟින් පමණි.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: "18px", color: "#1e3a8a", fontWeight: "800", margin: "0 0 8px" }}>
              3. ස්මාර්ට් ග්ලවුස් යාන්ත්‍රික ආරක්ෂාව (Pediatric Biomechanical Safety)
            </h2>
            <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.7", margin: 0 }}>
              Smart Glove උපකරණය කුඩා දරුවන්ගේ ඇඟිලි වලට හානියක් නොවන සේ නිර්මාණය කර ඇත. සර්වෝ මෝටර් නැමිය හැකි උපරිම කෝණය අංශක 0° සිට 85° දක්වා දැඩිව සීමා කර ඇති අතර (Angle Capping), ඕනෑම මොහොතක මෝටර් බලය විසන්ධි කළ හැකි <b>Emergency Stop Kill-Switch</b> එකකින් සමන්විතය.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: "18px", color: "#1e3a8a", fontWeight: "800", margin: "0 0 8px" }}>
              4. දෙමාපිය හා පාසල් කැමැත්ත (Informed Consent)
            </h2>
            <p style={{ fontSize: "14px", color: "#475569", lineHeight: "1.7", margin: 0 }}>
              විශේෂ පාසල් ආශ්‍රිතව සිදුකෙරෙන සියලුම ක්ෂේත්‍ර ඇගයීම් සිදුකරනු ලබන්නේ අදාළ පාසල් බලධාරීන්ගේ සහ දෙමාපියන්ගේ පූර්ව ලිඛිත කැමැත්ත (Signed Consent Forms) ලබාගැනීමෙන් පසුව පමණි.
            </p>
          </section>

        </div>
      </main>

      <Footer />
    </div>
  );
}