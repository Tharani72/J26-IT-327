import React, { useEffect, useState } from "react";
import Header from "../header_footer/Header";
import Footer from "../header_footer/Footer";

export default function HandAdmin() {
  const [user, setUser] = useState<any>(null);
  useEffect(() => {
    const u = localStorage.getItem("user");
    if (u) setUser(JSON.parse(u));
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc" }}>
      <Header />
      <main style={{ flex: 1, padding: "40px 20px", maxWidth: "1100px", margin: "0 auto", width: "100%" }}>
        <div style={{ background: "linear-gradient(135deg, #0d9488, #115e59)", color: "#fff", padding: "30px", borderRadius: "20px" }}>
          <h1>✋ Hand Assessment Admin Dashboard</h1>
          <p>Group Member Part 2: Hand gesture accuracy and assessment tools.</p>
        </div>
      </main>
      <Footer />
    </div>
  );
}