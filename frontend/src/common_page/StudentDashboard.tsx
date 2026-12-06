import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function StudentDashboard() {
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed.role !== "student") window.location.href = "/login";
      setUser(parsed);
    } else {
      window.location.href = "/login";
    }
  }, []);

  if (!user) return <div style={{ textAlign: "center", padding: "50px" }}>පූරණය වෙමින් පවතී...</div>;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc" }}>
      <Header />
      <main style={{ flex: 1, padding: "40px 20px", maxWidth: "900px", margin: "0 auto", width: "100%" }}>
        
        <div style={{ background: "linear-gradient(135deg, #2563eb, #1e3a8a)", color: "#fff", padding: "30px", borderRadius: "20px", marginBottom: "30px" }}>
          <h1 style={{ margin: 0, fontSize: "26px" }}>👦 ආයුබෝවන්, {user.full_name}!</h1>
          <p style={{ margin: "8px 0 0", opacity: 0.9 }}>ඔබගේ ශිෂ්‍ය ඉගෙනුම් පුවරුව (Student Portal)</p>
        </div>

        <div style={{ background: "#fff", padding: "30px", borderRadius: "20px", border: "1.5px solid #e2e8f0", textAlign: "center" }}>
          <span style={{ fontSize: "50px" }}>🎓</span>
          <h2 style={{ color: "#1e3a8a", margin: "15px 0 5px" }}>ඔබගේ පද්ධති හැඳුනුම්පත</h2>
          <div style={{ background: "#eff6ff", border: "2px dashed #2563eb", padding: "15px", borderRadius: "12px", display: "inline-block", margin: "15px 0", fontSize: "22px", fontWeight: "bold", color: "#2563eb" }}>
            {user.unique_id}
          </div>
          <p style={{ color: "#64748b", fontSize: "14px" }}>මෙම ID එක දෙමාපියන්ට හෝ ගුරුවරුන්ට ලබා දී ඔබගේ ගිණුම සම්බන්ධ කරගත හැක.</p>
        </div>

      </main>
      <Footer />
    </div>
  );
}