import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function GazeAdmin() {
  const [user, setUser] = useState<any>(null);
  useEffect(() => {
    const u = localStorage.getItem("user");
    if (u) setUser(JSON.parse(u));
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc" }}>
      <Header />
      <main style={{ flex: 1, padding: "40px 20px", maxWidth: "1100px", margin: "0 auto", width: "100%" }}>
        <div style={{ background: "linear-gradient(135deg, #2563eb, #1e3a8a)", color: "#fff", padding: "30px", borderRadius: "20px" }}>
          <h1>👁️ Gaze Interaction Admin Dashboard</h1>
          <p>Group Member Part 1: Eye tracking and Gaze interaction metrics.</p>
        </div>
        {/* ළමයාට මෙතැනින් ඉදිරියට තමන්ගේ part එක code කරගත හැක */}
      </main>
      <Footer />
    </div>
  );
}