import { homeTranslations } from "../common_page/homeTranslations";
import { useHomeLanguage } from "../common_page/HomeLanguage";

const quickLinkDestinations = [
  { key: "home", href: "/" },
  { key: "about", href: "/about" }, // 🟢 /about පිටුවට නිවැරදිව ලින්ක් කළා
  { key: "courses", href: "/dashboard" },
] as const;

export default function Footer() {
  const { language } = useHomeLanguage();
  const copy = homeTranslations[language].footer;

  return (
    <footer style={{
      background: "rgba(255, 255, 255, 0.95)",
      borderTop: "2px solid #e2e8f0",
      padding: "40px 36px 20px",
      marginTop: "auto",
      fontFamily: "'Quicksand', 'Nunito', Arial, sans-serif"
    }}>
      <div style={{
        maxWidth: "1280px",
        margin: "0 auto",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
        gap: "32px",
        marginBottom: "28px"
      }}>
        {/* Column 1: Brand Info */}
        <section>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
            <img src="/logo.png" alt="OmniSign SL logo" style={{ height: "42px" }} onError={(e) => (e.currentTarget.style.display = "none")} />
            <h2 style={{ fontSize: "20px", color: "#1e3a8a", margin: 0, fontWeight: "900" }}>OmniSign SL</h2>
          </div>
          <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
            {homeTranslations[language].navbar.tagline}
          </p>
          <p style={{ fontSize: "12px", color: "#94a3b8", marginTop: "10px", lineHeight: "1.5" }}>
            ප්‍රාථමික ශ්‍රවණාබාධිත සිසුන් උදෙසා Smart Glove සහ Gaze Detection මුසු කළ ශ්‍රී ලාංකේය සංඥා භාෂා ඉගෙනුම් පද්ධතිය.
          </p>
        </section>

        {/* Column 2: Quick Links */}
        <nav>
          <h3 style={{ fontSize: "15px", color: "#0f172a", marginBottom: "12px", fontWeight: "800" }}>{copy.quickLinks.heading}</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
            {quickLinkDestinations.map(item => (
              <li key={item.key}>
                <a href={item.href} style={{ textDecoration: "none", color: "#64748b", fontWeight: "600" }}>
                  {copy.quickLinks[item.key]}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Column 3: Support & Legal (About & Privacy Policy එකතු කළ තැන) */}
        <nav>
          <h3 style={{ fontSize: "15px", color: "#0f172a", marginBottom: "12px", fontWeight: "800" }}>
            {copy.support.heading} & ආචාරධර්ම
          </h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
            <li>
              <a 
                href="/about" 
                style={{ textDecoration: "none", color: "#64748b", fontWeight: "600", transition: "color 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.color = "#2563eb"}
                onMouseLeave={(e) => e.currentTarget.style.color = "#64748b"}
              >
                අප ගැන (About Us)
              </a>
            </li>
            <li>
              <a 
                href="/privacy-policy" 
                style={{ textDecoration: "none", color: "#64748b", fontWeight: "600", transition: "color 0.15s" }}
                onMouseEnter={(e) => e.currentTarget.style.color = "#2563eb"}
                onMouseLeave={(e) => e.currentTarget.style.color = "#64748b"}
              >
                රහස්‍යතා ප්‍රතිපත්තිය (Privacy Policy)
              </a>
            </li>
            <li>
              <span style={{ color: "#64748b", fontWeight: "600", cursor: "default" }}>
                {copy.support.faq}
              </span>
            </li>
            <li>
              <span style={{ color: "#64748b", fontWeight: "600", cursor: "default" }}>
                {copy.support.contact}
              </span>
            </li>
          </ul>
        </nav>

        {/* Column 4: Social / Community */}
        <section>
          <h3 style={{ fontSize: "15px", color: "#0f172a", marginBottom: "12px", fontWeight: "800" }}>{copy.social.heading}</h3>
          <p style={{ fontSize: "12px", color: "#64748b", lineHeight: "1.5", margin: 0 }}>{copy.social.message}</p>
        </section>
      </div>

      <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "14px", textAlign: "center", fontSize: "12px", color: "#94a3b8", fontWeight: "bold" }}>
        {copy.copyright}
      </div>
    </footer>
  );
}