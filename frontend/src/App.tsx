import HomePage from "./features/home/HomePage"
import StudentDashboard from "./features/tutor-analytics/pages/StudentDashboard"
import LearningLessons from "./features/tutor-analytics/pages/LearningLessons"
import TeacherDashboard from "./features/tutor-analytics/pages/TeacherDashboard"

function App() {
  const currentPath = window.location.pathname

  if (currentPath === "/learning-lessons") {
    return <LearningLessons />
  }

  if (currentPath === "/student-dashboard") {
    return <StudentDashboard studentId="ST001" />
  }

  if (currentPath === "/teacher-dashboard" || currentPath === "/teacher-dashboard/students") {
    return <TeacherDashboard />
  }

  return <HomePage />
}

export default App
