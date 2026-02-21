import { useState, useRef, useCallback } from "react";

const STEPS = [
  "Detecting candlestick patterns…",
  "Identifying support & resistance levels…",
  "Calculating risk / reward parameters…",
  "Analysing trend structure & momentum…",
  "Generating trade thesis & key levels…",
];

const PROMPT = (ctx) => `You are an expert technical analyst with 20+ years of experience. Analyse this chart image thoroughly.

Context: ${ctx}

Examine carefully for:
- Overall trend direction (bullish/bearish/neutral)
- Chart patterns (head & shoulders, double top/bottom, triangles, flags, wedges, channels, etc.)
- Support and resistance levels clearly visible on the chart
- Candlestick patterns (hammer, doji, engulfing, shooting star, etc.)
- Volume patterns if volume bars are visible
- Any indicators shown (RSI, MACD, Moving Averages, Bollinger Bands, etc.)
- Key price levels from the chart's y-axis

Return ONLY a valid JSON object — no markdown, no backticks, just raw JSON:
{
  "verdict": "BULLISH" | "BEARISH" | "NEUTRAL",
  "confidence": <integer 50-95>,
  "summary": "<one crisp sentence describing the setup>",
  "entry": { "value": "<price or zone>", "desc": "<why this entry>" },
  "stopLoss": { "value": "<price>", "desc": "<where and why SL>" },
  "takeProfit1": { "value": "<price>", "desc": "<first target>" },
  "takeProfit2": { "value": "<price or empty>", "desc": "<second target or empty>" },
  "riskReward": "<e.g. 1:2.5>",
  "support": { "value": "<level>", "desc": "<support description>" },
  "resistance": { "value": "<level>", "desc": "<resistance description>" },
  "patterns": [
    { "name": "<pattern>", "signal": "bullish"|"bearish"|"neutral", "emoji": "<emoji>", "desc": "<what it means here>" }
  ],
  "indicators": [
    { "name": "<indicator>", "reading": "<value or state>", "signal": "bull"|"bear"|"neutral" }
  ],
  "narrative": "<3-4 sentences detailed trade thesis. Use <strong> tags for key price levels.>",
  "riskLevel": <integer 1-10>,
  "trend": { "short": "up"|"down"|"sideways", "medium": "up"|"down"|"sideways" },
  "volumeNote": "<volume observation if visible, else 'Volume data not visible'>",
  "keyWarning": "<the single most important risk that would invalidate this thesis>"
}

Be specific — use actual price levels from the y-axis where readable.`;

export default function ChartAnalyst() {
  const [image, setImage] = useState(null);         // { base64, mediaType, url }
  const [ticker, setTicker] = useState("");
  const [timeframe, setTimeframe] = useState("");
  const [assetType, setAssetType] = useState("");
  const [loading, setLoading] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();
  const resultsRef = useRef();
  const stepTimer = useRef();

  const handleFile = useCallback((file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setImage({
        base64: dataUrl.split(",")[1],
        mediaType: file.type || "image/jpeg",
        url: dataUrl,
      });
      setResult(null);
      setError("");
    };
    reader.readAsDataURL(file);
  }, []);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  }, [handleFile]);

  const startSteps = () => {
    setStepIdx(0);
    let i = 0;
    stepTimer.current = setInterval(() => {
      i++;
      if (i < STEPS.length) setStepIdx(i);
    }, 1700);
  };
  const stopSteps = () => {
    clearInterval(stepTimer.current);
    setStepIdx(-1);
  };

  const runAnalysis = async () => {
    if (!image) return;
    setLoading(true);
    setError("");
    setResult(null);
    startSteps();

    const ctx = [
      ticker    ? `Ticker: ${ticker}`         : "",
      timeframe ? `Timeframe: ${timeframe}`   : "",
      assetType ? `Asset Type: ${assetType}`  : "",
    ].filter(Boolean).join(" | ") || "No additional context provided.";

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1500,
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
              { type: "text", text: PROMPT(ctx) },
            ],
          }],
        }),
      });

      stopSteps();

      if (!response.ok) {
        let msg = `API error ${response.status}`;
        try { const e = await response.json(); msg = e.error?.message || msg; } catch (_) {}
        throw new Error(msg);
      }

      const data = await response.json();
      const raw = data.content.map((b) => b.text || "").join("").trim();

      let analysis;
      try {
        const clean = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
        analysis = JSON.parse(clean);
      } catch (_) {
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) analysis = JSON.parse(m[0]);
        else throw new Error("Could not parse response. Please try again.");
      }

      setResult(analysis);
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err) {
      stopSteps();
      setError(err.message || "Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setResult(null);
    setError("");
    setTicker("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ─── Colour helpers ───────────────────────────────────────────
  const v = result ? (result.verdict || "NEUTRAL").toUpperCase() : "NEUTRAL";
  const vColor  = v === "BULLISH" ? "#00e87a" : v === "BEARISH" ? "#ff3b5c" : "#f0a500";
  const vBg     = v === "BULLISH" ? "rgba(0,232,122,0.07)" : v === "BEARISH" ? "rgba(255,59,92,0.07)" : "rgba(240,165,0,0.07)";
  const vBorder = v === "BULLISH" ? "rgba(0,232,122,0.28)" : v === "BEARISH" ? "rgba(255,59,92,0.28)" : "rgba(240,165,0,0.28)";
  const vEmoji  = v === "BULLISH" ? "📈" : v === "BEARISH" ? "📉" : "⚖️";

  const sigColor  = (s) => s?.includes("bull") ? "#00e87a" : s?.includes("bear") ? "#ff3b5c" : "#f0a500";
  const trendDir  = (d) => d === "up" ? "▲ UPTREND" : d === "down" ? "▼ DOWNTREND" : "↔ SIDEWAYS";
  const trendCol  = (d) => d === "up" ? "#00e87a" : d === "down" ? "#ff3b5c" : "#f0a500";
  const riskLevel = result ? Math.max(1, Math.min(10, parseInt(result.riskLevel) || 5)) : 5;
  const riskColor = riskLevel <= 3 ? "#00e87a" : riskLevel <= 6 ? "#f0a500" : "#ff3b5c";

  // ─── Styles ───────────────────────────────────────────────────
  const S = {
    root: {
      fontFamily: "'DM Sans', sans-serif",
      background: "#080b0f",
      color: "#c8d8e8",
      minHeight: "100vh",
      padding: "0 0 80px",
    },
    shell: { maxWidth: 960, margin: "0 auto", padding: "28px 20px" },
    header: {
      display: "flex", alignItems: "flex-end", justifyContent: "space-between",
      borderBottom: "1px solid #1a2535", paddingBottom: 18, marginBottom: 32,
    },
    logoTop: {
      fontFamily: "'Bebas Neue', sans-serif", fontSize: "clamp(2rem,6vw,3.2rem)",
      letterSpacing: 5, color: "#00e87a", lineHeight: 1,
      textShadow: "0 0 40px rgba(0,232,122,0.3)",
    },
    logoSub: { fontFamily: "monospace", fontSize: "0.58rem", color: "#4a6070", letterSpacing: 3, marginTop: 4 },
    statusRow: { display: "flex", alignItems: "center", gap: 8, fontFamily: "monospace", fontSize: "0.6rem", color: "#4a6070" },
    dot: { width: 7, height: 7, borderRadius: "50%", background: "#00e87a", boxShadow: "0 0 10px #00e87a" },

    dropZone: {
      border: `2px dashed ${dragOver ? "#00e87a" : "#243040"}`,
      borderRadius: 6, padding: image ? 0 : "52px 24px",
      textAlign: "center", cursor: "pointer",
      background: dragOver ? "rgba(0,232,122,0.03)" : "#0c1017",
      marginBottom: 20, position: "relative", overflow: "hidden",
      transition: "border-color .2s, background .2s",
      boxShadow: dragOver ? "0 0 40px rgba(0,232,122,0.08)" : "none",
    },
    previewImg: { width: "100%", maxHeight: 500, objectFit: "contain", display: "block", borderRadius: 4 },
    changeHint: {
      position: "absolute", bottom: 10, right: 12,
      fontFamily: "monospace", fontSize: "0.58rem", color: "#4a6070",
      background: "rgba(8,11,15,0.9)", padding: "4px 10px",
      borderRadius: 3, border: "1px solid #1a2535", letterSpacing: 1,
    },
    dropTitle: { fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.6rem", letterSpacing: 3, color: "#c8d8e8", marginBottom: 8, marginTop: 14 },
    dropSub: { fontFamily: "monospace", fontSize: "0.63rem", color: "#4a6070", letterSpacing: 1 },

    ctxRow: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 16 },
    ctxLabel: { fontFamily: "monospace", fontSize: "0.56rem", color: "#4a6070", letterSpacing: 2.5, textTransform: "uppercase", marginBottom: 7, display: "block" },
    ctxInput: {
      background: "#0c1017", border: "1px solid #243040", color: "#c8d8e8",
      fontFamily: "monospace", fontSize: "0.82rem", padding: "10px 12px",
      borderRadius: 4, outline: "none", width: "100%", transition: "border-color .18s",
    },

    analyseBtn: {
      width: "100%", padding: 17, border: "none", cursor: image && !loading ? "pointer" : "not-allowed",
      background: image && !loading ? "#00e87a" : "#1a2535",
      color: image && !loading ? "#000" : "#4a6070",
      fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.5rem", letterSpacing: 5,
      borderRadius: 4, marginBottom: 28,
      boxShadow: image && !loading ? "0 0 20px rgba(0,232,122,0.2)" : "none",
      transition: "all .2s",
    },

    loadingBox: {
      textAlign: "center", padding: "60px 20px",
      border: "1px solid #1a2535", borderRadius: 6, background: "#0c1017", marginBottom: 28,
    },
    barsWrap: { display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 4, height: 44, marginBottom: 20 },

    errorBox: {
      background: "rgba(255,59,92,0.07)", border: "1px solid rgba(255,59,92,0.3)",
      borderRadius: 4, padding: "14px 18px", marginBottom: 20,
      fontFamily: "monospace", fontSize: "0.75rem", color: "#ff3b5c", lineHeight: 1.6,
    },

    verdictBanner: {
      display: "flex", alignItems: "center", gap: 20,
      borderRadius: 6, padding: "22px 20px", marginBottom: 20,
      background: vBg, border: `1.5px solid ${vBorder}`, position: "relative", overflow: "hidden",
    },
    verdictTitle: {
      fontFamily: "'Bebas Neue', sans-serif", fontSize: "2.2rem",
      letterSpacing: 4, color: vColor, textShadow: `0 0 30px ${vColor}55`,
      lineHeight: 1, marginBottom: 5,
    },
    confNum: { fontFamily: "'Bebas Neue', sans-serif", fontSize: "2.4rem", color: vColor, lineHeight: 1 },

    levelsGrid: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 20 },
    levelCard: (accent) => ({
      background: "#0c1017", borderRadius: 4, padding: "16px 14px",
      border: "1px solid #1a2535", position: "relative", overflow: "hidden",
    }),
    levelAccent: (color) => ({
      position: "absolute", top: 0, left: 0, right: 0, height: 2,
      background: color, boxShadow: `0 0 10px ${color}80`,
    }),
    levelValue: { fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.5rem", letterSpacing: 2, color: "#c8d8e8", marginBottom: 4, lineHeight: 1.1 },
    levelDesc: { fontSize: "0.7rem", color: "#4a6070", lineHeight: 1.45 },

    sectionBlock: { background: "#0c1017", border: "1px solid #1a2535", borderRadius: 4, padding: 20, marginBottom: 16 },
    sectionHead: {
      display: "flex", alignItems: "center", gap: 10,
      fontFamily: "monospace", fontSize: "0.6rem", letterSpacing: 2.5,
      textTransform: "uppercase", color: "#7a9ab0",
      marginBottom: 16, paddingBottom: 10, borderBottom: "1px solid #1a2535",
    },

    patternItem: {
      display: "flex", alignItems: "flex-start", gap: 14,
      padding: "12px 14px", background: "rgba(255,255,255,0.02)",
      borderRadius: 3, border: "1px solid #1a2535", marginBottom: 10,
    },
    indItem: {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "10px 12px", background: "rgba(255,255,255,0.02)",
      borderRadius: 3, border: "1px solid #1a2535",
    },

    narrativeText: {
      fontSize: "0.88rem", color: "#7a9ab0", lineHeight: 1.8,
      borderLeft: "2px solid #243040", paddingLeft: 18,
    },

    riskBarTrack: { flex: 1, height: 5, background: "#1a2535", borderRadius: 99, overflow: "hidden" },
    riskBarFill: (pct, col) => ({
      height: "100%", borderRadius: 99, width: `${pct}%`,
      background: col, transition: "width 1.2s cubic-bezier(.4,0,.2,1)",
    }),

    disclaimer: {
      fontFamily: "monospace", fontSize: "0.57rem", color: "#4a6070",
      textAlign: "center", padding: "16px 20px",
      borderTop: "1px solid #1a2535", marginTop: 28, lineHeight: 1.8,
    },
    resetBtn: {
      width: "100%", padding: "11px", border: "1px solid #243040",
      borderRadius: 3, background: "transparent", color: "#4a6070",
      fontFamily: "monospace", fontSize: "0.68rem", letterSpacing: 2,
      cursor: "pointer", marginTop: 4,
    },
  };

  // ─── Animated bars ──────────────────────────────────────────
  const barHeights = [12, 26, 40, 26, 14, 32, 18];
  const keyframes = `
    @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@300;400;500&display=swap');
    @keyframes barBounce { 0%,100%{transform:scaleY(0.35);opacity:0.35} 50%{transform:scaleY(1);opacity:1} }
    @keyframes pulseDot  { 0%,100%{opacity:1} 50%{opacity:0.3} }
    @keyframes fadeUp    { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:none} }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    input, select { box-sizing: border-box; }
    input:focus, select:focus { border-color: #00e87a !important; outline: none; }
  `;

  return (
    <div style={S.root}>
      <style>{keyframes}</style>

      <div style={S.shell}>
        {/* HEADER */}
        <header style={S.header}>
          <div>
            <div style={S.logoTop}>CHART ANALYST</div>
            <div style={S.logoSub}>// AI-POWERED TECHNICAL ANALYSIS ENGINE</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={S.statusRow}>
              <div style={{ ...S.dot, animation: "pulseDot 2s infinite" }} />
              <span>SYSTEM ONLINE</span>
            </div>
            <div style={{ fontFamily: "monospace", fontSize: "0.52rem", color: "#243040", marginTop: 5, letterSpacing: 2 }}>
              v2.0 · CLAUDE SONNET
            </div>
          </div>
        </header>

        {/* DROP ZONE */}
        <div
          style={S.dropZone}
          onClick={() => fileRef.current.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          {image ? (
            <>
              <img src={image.url} alt="Chart" style={S.previewImg} />
              <div style={S.changeHint}>↺ click to change</div>
            </>
          ) : (
            <>
              <div style={{ fontSize: "2.8rem", opacity: 0.35, marginBottom: 2 }}>📊</div>
              <div style={S.dropTitle}>DROP CHART HERE</div>
              <div style={S.dropSub}>Click to upload or drag & drop · <span style={{ color: "#00e87a" }}>PNG / JPG / WEBP</span></div>
              <div style={{ ...S.dropSub, marginTop: 6, opacity: 0.4 }}>
                TradingView · Binance · Yahoo Finance · Any chart screenshot
              </div>
            </>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }}
          onChange={(e) => handleFile(e.target.files[0])} />

        {/* CONTEXT */}
        <div style={S.ctxRow}>
          {[
            { label: "Ticker / Symbol", val: ticker, set: setTicker, placeholder: "SJVN, BTC, AAPL…", type: "input" },
            { label: "Timeframe", val: timeframe, set: setTimeframe, opts: ["1 min","5 min","15 min","30 min","1 hour","4 hour","Daily","Weekly","Monthly"], type: "select" },
            { label: "Asset Type", val: assetType, set: setAssetType, opts: ["Stock","Cryptocurrency","Forex","Commodity","Index","ETF"], type: "select" },
          ].map(({ label, val, set, placeholder, opts, type }) => (
            <div key={label}>
              <label style={S.ctxLabel}>{label}</label>
              {type === "input" ? (
                <input style={S.ctxInput} value={val} onChange={(e) => set(e.target.value)} placeholder={placeholder} />
              ) : (
                <select style={{ ...S.ctxInput, appearance: "none" }} value={val} onChange={(e) => set(e.target.value)}>
                  <option value="">Select…</option>
                  {opts.map((o) => <option key={o}>{o}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>

        {/* ANALYSE BUTTON */}
        <button style={S.analyseBtn} onClick={runAnalysis} disabled={!image || loading}>
          {loading ? "ANALYSING…" : "ANALYSE CHART"}
        </button>

        {/* ERROR */}
        {error && <div style={S.errorBox}>⚠ {error}</div>}

        {/* LOADING */}
        {loading && (
          <div style={S.loadingBox}>
            <div style={S.barsWrap}>
              {barHeights.map((h, i) => (
                <div key={i} style={{
                  width: 4, height: h, background: "#00e87a", borderRadius: 2,
                  boxShadow: "0 0 8px rgba(0,232,122,0.5)",
                  animation: `barBounce 1s ${i * 0.1}s ease-in-out infinite`,
                }} />
              ))}
            </div>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: "1.2rem", letterSpacing: 4, color: "#00e87a", marginBottom: 6 }}>
              READING CHART
            </div>
            <div style={{ fontFamily: "monospace", fontSize: "0.65rem", color: "#4a6070", letterSpacing: 2, marginBottom: 20 }}>
              AI ANALYSIS IN PROGRESS
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 340, margin: "0 auto", textAlign: "left" }}>
              {STEPS.map((step, i) => (
                <div key={i} style={{
                  fontFamily: "monospace", fontSize: "0.6rem", letterSpacing: 0.5,
                  color: i === stepIdx ? "#00e87a" : i < stepIdx ? "#4a6070" : "transparent",
                  transition: "color .4s",
                }}>
                  › {step}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RESULTS */}
        {result && (
          <div ref={resultsRef} style={{ animation: "fadeUp .4s ease" }}>

            {/* VERDICT */}
            <div style={S.verdictBanner}>
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${vColor}, transparent)` }} />
              <div style={{ fontSize: "2.2rem", flexShrink: 0 }}>{vEmoji}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "monospace", fontSize: "0.56rem", letterSpacing: 3, opacity: 0.5, marginBottom: 4 }}>
                  // ANALYSIS COMPLETE · TRADE DIRECTION
                </div>
                <div style={S.verdictTitle}>{v}</div>
                <div style={{ fontSize: "0.84rem", color: "#7a9ab0", lineHeight: 1.5 }}>{result.summary}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={S.confNum}>{result.confidence}%</div>
                <div style={{ fontFamily: "monospace", fontSize: "0.5rem", color: "#4a6070", letterSpacing: 2, marginTop: 3 }}>CONFIDENCE</div>
              </div>
            </div>

            {/* KEY LEVELS */}
            <div style={S.levelsGrid}>
              {[
                { type: "entry",      label: "📍 Entry Zone",   color: "#3b9eff", val: result.entry?.value,       desc: result.entry?.desc },
                { type: "sl",         label: "🛑 Stop Loss",    color: "#ff3b5c", val: result.stopLoss?.value,    desc: result.stopLoss?.desc },
                { type: "rr",         label: "⚖️ Risk/Reward",  color: "#f0a500", val: result.riskReward,         desc: "Risk-to-reward ratio" },
                { type: "tp1",        label: "🎯 Take Profit 1", color: "#00e87a", val: result.takeProfit1?.value, desc: result.takeProfit1?.desc },
                ...(result.takeProfit2?.value ? [{ type: "tp2", label: "🎯 Take Profit 2", color: "#00e87a", val: result.takeProfit2.value, desc: result.takeProfit2.desc }] : []),
                { type: "support",    label: "🟣 Support",      color: "#8b5cf6", val: result.support?.value,     desc: result.support?.desc },
                { type: "resistance", label: "🟠 Resistance",   color: "#f97316", val: result.resistance?.value,  desc: result.resistance?.desc },
              ].map(({ type, label, color, val, desc }) => (
                <div key={type} style={S.levelCard(color)}>
                  <div style={S.levelAccent(color)} />
                  <div style={{ fontFamily: "monospace", fontSize: "0.55rem", letterSpacing: 2, color, marginBottom: 9 }}>{label}</div>
                  <div style={S.levelValue}>{val || "—"}</div>
                  <div style={S.levelDesc}>{desc || ""}</div>
                </div>
              ))}
            </div>

            {/* PATTERNS */}
            <div style={S.sectionBlock}>
              <div style={S.sectionHead}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#3b9eff", flexShrink: 0 }} />
                CHART PATTERNS DETECTED
              </div>
              {(result.patterns || []).length === 0 ? (
                <div style={{ fontFamily: "monospace", fontSize: "0.7rem", color: "#4a6070" }}>No distinct patterns identified.</div>
              ) : (result.patterns).map((p, i) => {
                const sig = (p.signal || "").toLowerCase();
                const sc = sig.includes("bull") ? "#00e87a" : sig.includes("bear") ? "#ff3b5c" : "#f0a500";
                const sbg = sig.includes("bull") ? "rgba(0,232,122,0.08)" : sig.includes("bear") ? "rgba(255,59,92,0.08)" : "rgba(240,165,0,0.08)";
                return (
                  <div key={i} style={S.patternItem}>
                    <div style={{ fontSize: "1.4rem", flexShrink: 0, marginTop: 1 }}>{p.emoji || "📊"}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: "monospace", fontSize: "0.76rem", color: "#c8d8e8", fontWeight: 600, marginBottom: 3 }}>{p.name}</div>
                      <div style={{ fontSize: "0.76rem", color: "#7a9ab0", lineHeight: 1.5 }}>{p.desc}</div>
                    </div>
                    <div style={{ fontFamily: "monospace", fontSize: "0.56rem", letterSpacing: 1, padding: "3px 9px", borderRadius: 99, color: sc, background: sbg, border: `1px solid ${sc}33`, flexShrink: 0 }}>
                      {sig.toUpperCase()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* INDICATORS */}
            <div style={S.sectionBlock}>
              <div style={S.sectionHead}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#f0a500", flexShrink: 0 }} />
                INDICATOR READINGS
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {(result.indicators || []).length === 0 ? (
                  <div style={{ fontFamily: "monospace", fontSize: "0.7rem", color: "#4a6070", gridColumn: "span 2" }}>No indicators visible in chart.</div>
                ) : (result.indicators).map((ind, i) => (
                  <div key={i} style={S.indItem}>
                    <span style={{ fontFamily: "monospace", fontSize: "0.67rem", color: "#7a9ab0" }}>{ind.name}</span>
                    <span style={{ fontFamily: "monospace", fontSize: "0.7rem", fontWeight: 600, color: sigColor(ind.signal) }}>{ind.reading}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* TREND + RISK */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              <div style={{ ...S.sectionBlock, marginBottom: 0 }}>
                <div style={S.sectionHead}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#00e87a", flexShrink: 0 }} />
                  TREND STRUCTURE
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { label: "Short-term", dir: result.trend?.short },
                    { label: "Medium-term", dir: result.trend?.medium },
                  ].map(({ label, dir }) => (
                    <div key={label} style={S.indItem}>
                      <span style={{ fontFamily: "monospace", fontSize: "0.67rem", color: "#7a9ab0" }}>{label}</span>
                      <span style={{ fontFamily: "monospace", fontSize: "0.68rem", fontWeight: 600, color: trendCol(dir) }}>{trendDir(dir)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ ...S.sectionBlock, marginBottom: 0 }}>
                <div style={S.sectionHead}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#ff3b5c", flexShrink: 0 }} />
                  RISK ASSESSMENT
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontFamily: "monospace", fontSize: "0.58rem", color: "#7a9ab0", width: 80, flexShrink: 0 }}>RISK LEVEL</span>
                  <div style={S.riskBarTrack}>
                    <div style={S.riskBarFill(Math.round((riskLevel / 10) * 100), riskColor)} />
                  </div>
                  <span style={{ fontFamily: "monospace", fontSize: "0.6rem", color: "#c8d8e8", flexShrink: 0 }}>{riskLevel}/10</span>
                </div>
                <div style={{ marginTop: 12, fontFamily: "monospace", fontSize: "0.65rem", color: "#4a6070", lineHeight: 1.55 }}>
                  📊 {result.volumeNote || "—"}
                </div>
              </div>
            </div>

            {/* NARRATIVE */}
            <div style={S.sectionBlock}>
              <div style={S.sectionHead}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: vColor, flexShrink: 0 }} />
                TRADE THESIS & NARRATIVE
              </div>
              <div style={S.narrativeText} dangerouslySetInnerHTML={{ __html: result.narrative || "—" }} />
            </div>

            {/* KEY WARNING */}
            {result.keyWarning && (
              <div style={{ ...S.sectionBlock, borderColor: "rgba(255,59,92,0.3)", background: "rgba(255,59,92,0.04)" }}>
                <div style={S.sectionHead}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#ff3b5c", flexShrink: 0 }} />
                  ⚠ KEY RISK — INVALIDATION SCENARIO
                </div>
                <div style={{ fontFamily: "monospace", fontSize: "0.74rem", color: "#ff3b5c", lineHeight: 1.65 }}>
                  {result.keyWarning}
                </div>
              </div>
            )}

            <button style={S.resetBtn} onClick={reset}
              onMouseEnter={(e) => { e.target.style.borderColor = "#c8d8e8"; e.target.style.color = "#c8d8e8"; }}
              onMouseLeave={(e) => { e.target.style.borderColor = "#243040"; e.target.style.color = "#4a6070"; }}>
              › ANALYSE ANOTHER CHART
            </button>
          </div>
        )}

        {/* DISCLAIMER */}
        <div style={S.disclaimer}>
          <span style={{ color: "#ff3b5c" }}>⚠ DISCLAIMER:</span> AI-generated technical analysis for{" "}
          <strong>educational purposes only</strong>.<br />
          Not financial advice. Always do your own research. Past patterns do not guarantee future results.
        </div>
      </div>
    </div>
  );
}
