import { HomeLanguageProvider } from "./common_page/HomeLanguage";
import HomePage from "./common_page/HomePage";
import LoginPage from "./common_page/LoginPage";
import RegisterPage from "./common_page/RegisterPage";
import AboutPage from "./common_page/AboutPage";
import PrivacyPolicyPage from "./common_page/PrivacyPolicyPage";
import GloveDashboardPage from "./pages/GloveDashboardPage";
import SignCalibrationTool from "./pages/SignCalibrationTool";
import Header from "./header_footer/Header";
import Footer from "./header_footer/Footer";
import GazeAdmin from "./admin/GazeAdmin";
import HandAdmin from "./admin/HandAdmin";
import GloveAdmin from "./admin/GloveAdmin";
import TutorAdmin from "./admin/TutorAdmin";

import StudentDashboard from "./common_page/StudentDashboard";
import TeacherDashboard from "./common_page/TeacherDashboard";
import ParentDashboard from "./common_page/ParentDashboard";

// 👇 අනිත් Members ලා 3 දෙනා Pages හැදුවම මෙතනින් Import කරන්න:
// import VisionPage from "./pages/VisionPage";
// import EyeGazePage from "./pages/EyeGazePage";
// import AiTutorPage from "./pages/AiTutorPage";

export default function App() {
  return (
    <HomeLanguageProvider>
      <AppRoutes />
    </HomeLanguageProvider>
  );
}

function AppRoutes() {
  const currentPath = window.location.pathname;

  // 1. Glove Hardware Calibration Tool
  if (currentPath === "/glove-setup") {
    return <SignCalibrationTool />;
  }

  // 2. Login Page
  if (currentPath === "/login") {
    return <LoginPage />;
  }

  // 3. Register Page
  if (currentPath === "/register") {
    return <RegisterPage />;
  }

  // 4. About Us Page
  if (currentPath === "/about") {
    return <AboutPage />;
  }

  // 5. Privacy Policy Page
  if (currentPath === "/privacy-policy") {
    return <PrivacyPolicyPage />;
  }

  // 🌟 6. Student Dashboard / Practice Page
  if (currentPath === "/student-dashboard" || currentPath === "/dashboard" || currentPath === "/practice") {
    return <StudentDashboard />;
  }

  // ==========================================================
  // 🎯 STUDENT DASHBOARD එකේ කොටස් 4 (4 Member Components)
  // ==========================================================

  // Component 01: 3D Vision
  if (currentPath === "/student/3d-vision") {
    // 🟢 Member 1 page එක හැදුවම පහත පේළිය වෙනුවට `return <VisionPage />;` දාන්න
    return <ModulePlaceholder title="Component 01 • 3D Vision (සංඥා පුහුණුව)" icon="🤟" />;
  }

  // Component 02: Smart Glove (දැනටමත් Page එක තියෙනවා!)
  if (currentPath === "/student/smart-glove") {
    return <GloveDashboardPage />;
  }

  // Component 03: AI Tutor
  if (currentPath === "/student/ai-tutor") {
    // 🟢 Member 3 page එක හැදුවම පහත පේළිය වෙනුවට `return <AiTutorPage />;` දාන්න
    return <ModulePlaceholder title="Component 03 • AI Tutor (AI කතාන්දර සහ ක්‍රීඩා)" icon="🤖" />;
  }

  // Component 04: Eye Gaze
  if (currentPath === "/student/eye-gaze") {
    // 🟢 Member 4 page එක හැදුවම පහත පේළිය වෙනුවට `return <EyeGazePage />;` දාන්න
    return <ModulePlaceholder title="Component 04 • Eye Gaze (අක්ෂි බැල්ම)" icon="👁️" />;
  }

  // ==========================================================

  // 🌟 7. Teacher Dashboard Page
  if (currentPath === "/teacher-dashboard") {
    return <TeacherDashboard />;
  }

  // 🌟 8. Parent Dashboard Page
  if (currentPath === "/parent-dashboard") {
    return <ParentDashboard />;
  }

  // 🌟 9. Admin Dashboards (මේවා HomePage එකට උඩින් තියෙන්න ඕනේ!)
  if (currentPath === "/admin/gaze") {
    return <GazeAdmin />;
  }
  if (currentPath === "/admin/hand") {
    return <HandAdmin />;
  }
  if (currentPath === "/admin/glove") {
    return <GloveAdmin />;
  }
  if (currentPath === "/admin/tutor") {
    return <TutorAdmin />;
  }

  // 10. Default: Home Page (හැමතිස්සෙම අන්තිමට තියෙන්න ඕනේ)
  return <HomePage />;
}

// අනිත් Members ලා Pages හදනකම් Test කරන්න තාවකාලික පිටුවක්
function ModulePlaceholder({ title, icon }: { title: string; icon: string }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc" }}>
      <Header />
      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 20px" }}>
        <div style={{
          background: "#fff",
          padding: "48px 36px",
          borderRadius: "28px",
          border: "2px solid #bfdbfe",
          boxShadow: "0 15px 35px rgba(37, 99, 235, 0.08)",
          textAlign: "center",
          maxWidth: "500px",
          width: "100%"
        }}>
          <div style={{ fontSize: "56px", marginBottom: "16px" }}>{icon}</div>
          <h2 style={{ color: "#1e3a8a", fontSize: "24px", fontWeight: "900", margin: "0 0 10px" }}>
            {title}
          </h2>
          <p style={{ color: "#64748b", fontSize: "15px", marginBottom: "28px", lineHeight: 1.6 }}>
            මෙම ඉගෙනුම් අංශය සාර්ථකව සම්බන්ධ කර ඇත. අදාළ Member ගේ Page එක සම්පූර්ණ කළ පසු මෙතැනින් එය දිස්වනු ඇත.
          </p>
          <a
            href="/student-dashboard"
            style={{
              display: "inline-block",
              background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
              color: "#fff",
              padding: "12px 28px",
              borderRadius: "16px",
              textDecoration: "none",
              fontWeight: "bold",
              fontSize: "14px"
            }}
          >
            ⬅ Student Dashboard වෙත ආපසු යන්න
          </a>
        </div>
      </main>
      <Footer />
    </div>
  );
}