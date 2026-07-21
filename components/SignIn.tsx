"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Aperture, Check, Film, Layers3, Sparkles } from "lucide-react";

export function SignIn() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    setLoading(true);
    setError("");
    const response = await fetch("/api/auth", { method: "POST" });
    if (!response.ok) {
      setError("We couldn't open your workspace. Try again.");
      setLoading(false);
      return;
    }
    router.push("/studio");
    router.refresh();
  }

  return (
    <main className="auth-page">
      <section className="auth-showcase">
        <div className="brand brand-large"><span className="brand-mark"><Aperture size={21} /></span><span>viz360</span></div>
        <div className="auth-message">
          <h1>Direct the story.<br /><span>Keep every decision.</span></h1>
          <p>Move from idea to approved animatic in one production workspace—while AI stays reviewable, traceable, and under your control.</p>
          <div className="auth-points">
            <span><Check size={15} /> Editable AI variants</span>
            <span><Check size={15} /> Real timeline control</span>
            <span><Check size={15} /> Non-destructive workflow</span>
          </div>
        </div>
        <div className="auth-orbit" aria-hidden="true">
          <div><Film size={20} /></div><div><Layers3 size={20} /></div><div><Sparkles size={20} /></div>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <span className="auth-icon"><Aperture size={22} /></span>
          <h2>Welcome to Viz 360</h2>
          <p>Open the seeded production workspace and explore the complete workflow.</p>
          <button className="button primary wide" onClick={signIn} disabled={loading}>
            {loading ? "Opening workspace…" : "Continue as Sumit"}<ArrowRight size={17} />
          </button>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="demo-note"><span className="status-dot green" /> Local demo mode · no API key required</div>
        </div>
      </section>
    </main>
  );
}
