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

  // 🌟 7. Teacher Dashboard Page
  if (currentPath === "/teacher-dashboard") {
    return <TeacherDashboard />;
  }

  // 🌟 8. Parent Dashboard Page
  if (currentPath === "/parent-dashboard") {
    return <ParentDashboard />;
  }

  // 9. Default: Home Page
  return <HomePage />;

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

}