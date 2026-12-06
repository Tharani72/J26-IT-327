import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function ParentDashboard() {
  const [user, setUser] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "parent") window.location.href = "/login";
      setUser(parsed);

      // Fetch linked student data
      fetch(`http://localhost:5000/api/auth/parent/students/${parsed.unique_id}`)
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
        
        <div style={{ background: "linear-gradient(135deg, #7c3aed, #4c1d95)", color: "#fff", padding: "30px", borderRadius: "20px", marginBottom: "30px" }}>
          <h1 style={{ margin: 0, fontSize: "26px" }}>👨‍👩‍👦 දෙමාපිය පුවරුව - {user.full_name}</h1>
          <p style={{ margin: "8px 0 0", opacity: 0.9 }}>ඔබගේ ගිණුම් හැඳුනුම්පත: <strong>{user.unique_id}</strong></p>
        </div>

        <h2 style={{ color: "#1e3a8a", marginBottom: "20px" }}>🌟 මගේ දරුවාගේ ප්‍රගති වාර්තාව</h2>

        {loading ? (
          <p>ದත්ත ලබාගනිමින් පවතී...</p>
        ) : students.length === 0 ? (
          <div style={{ background: "#fff", padding: "30px", borderRadius: "16px", textAlign: "center", border: "1px solid #e2e8f0" }}>
            <p style={{ color: "#64748b" }}>තවම කිසිදු දරුවෙකු සම්බන්ධ කර නැත.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "20px" }}>
            {students.map((stu) => (
              <div key={stu.unique_id} style={{ background: "#fff", padding: "22px", borderRadius: "16px", border: "1.5px solid #7c3aed", boxShadow: "0 4px 15px rgba(124,58,237,0.08)" }}>
                <h3 style={{ margin: "0 0 10px", color: "#1e3a8a" }}>🧒 දරුවා: {stu.full_name}</h3>
                <p style={{ fontSize: "13px", color: "#64748b", margin: "4px 0" }}><strong>Student ID:</strong> {stu.unique_id}</p>
                <p style={{ fontSize: "13px", color: "#64748b", margin: "4px 0" }}><strong>වයස:</strong> {stu.age || "නොමැත"} අවුරුදු</p>
                <p style={{ fontSize: "13px", color: "#64748b", margin: "4px 0" }}><strong>පාසල් කේතය:</strong> {stu.school_code}</p>
                
                <div style={{ marginTop: "15px", padding: "12px", background: "#f5f3ff", borderRadius: "10px", fontSize: "13px", border: "1px solid #ede9fe" }}>
                  📈 අද දින ක්‍රියාකාරකම් මට්ටම: <strong style={{ color: "#7c3aed" }}>ඉතා හොඳයි (Active)</strong>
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