import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function TeacherDashboard() {
  const [user, setUser] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "teacher") window.location.href = "/login";
      setUser(parsed);

      // Fetch students belonging to teacher's school
      fetch(`http://localhost:5000/api/auth/teacher/students/${parsed.school_code}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) setStudents(data.students);
        })
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    } else {
      window.location.href = "/login";
    }
  }, []);

  if (!user) return <div style={{ textAlign: "center", padding: "50px" }}>පූරණය වෙමින් පවතී...</div>;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc" }}>
      <Header />
      <main style={{ flex: 1, padding: "40px 20px", maxWidth: "1100px", margin: "0 auto", width: "100%" }}>
        
        <div style={{ background: "linear-gradient(135deg, #0d9488, #115e59)", color: "#fff", padding: "30px", borderRadius: "20px", marginBottom: "30px" }}>
          <h1 style={{ margin: 0, fontSize: "26px" }}>👩‍🏫 ගුරු උපදේශක පුවරුව - {user.full_name}</h1>
          <p style={{ margin: "8px 0 0", opacity: 0.9 }}>පාසල් කේතය (School Code): <strong>{user.school_code}</strong></p>
        </div>

        <h2 style={{ color: "#1e3a8a", marginBottom: "20px" }}>🏫 ඔබගේ පාසලේ ලියාපදිංචි සියලුම සිසුන් ({students.length})</h2>

        {loading ? (
          <p>දත්ත ලබාගනිමින් පවතී...</p>
        ) : students.length === 0 ? (
          <div style={{ background: "#fff", padding: "30px", borderRadius: "16px", textAlign: "center", border: "1px solid #e2e8f0" }}>
            <p style={{ color: "#64748b" }}>මෙම පාසලේ තවම සිසුන් ලියාපදිංචි වී නැත.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "20px" }}>
            {students.map((stu) => (
              <div key={stu.unique_id} style={{ background: "#fff", padding: "22px", borderRadius: "16px", border: "1.5px solid #e2e8f0", boxShadow: "0 4px 15px rgba(0,0,0,0.03)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <h3 style={{ margin: 0, color: "#1e3a8a" }}>{stu.full_name}</h3>
                  <span style={{ background: "#dcfce7", color: "#166534", padding: "4px 8px", borderRadius: "6px", fontSize: "12px", fontWeight: "bold" }}>Active</span>
                </div>
                <p style={{ fontSize: "13px", color: "#64748b", margin: "4px 0" }}><strong>Student ID:</strong> {stu.unique_id}</p>
                <p style={{ fontSize: "13px", color: "#64748b", margin: "4px 0" }}><strong>වයස:</strong> {stu.age || "නොමැත"} අවුරුදු</p>
                <div style={{ marginTop: "15px", padding: "10px", background: "#f8fafc", borderRadius: "10px", fontSize: "12px", border: "1px solid #e2e8f0" }}>
                  📊 සංඥා භාෂා ඉගෙනුම් ප්‍රගතිය: <strong style={{ color: "#0d9488" }}>ප්‍රශස්ත මට්ටමක පවතී</strong>
                </div>
              </div>
            ))}
          </div>
        )}

      </main>
      <Footer />
    </div>
  );
}