"use client";
import React, { useState } from "react";
import Image from "next/image";
import Icon from "./Icon";

export default function ImageUpload({ studentId, month, onUploaded }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [amount, setAmount] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  function handleFileChange(e) {
    setError(""); setUrl(""); setPreview("");
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { setError("画像ファイルを選択してください"); return; }
    setFile(f);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result);
    reader.readAsDataURL(f);
  }

  async function upload() {
    if (!file || !studentId) return;
    setProgress(10); setError("");
    const reader = new FileReader();
    reader.onerror = () => { setError("画像の読み込みに失敗しました"); setProgress(0); };
    reader.onload = async () => {
      const base64Data = reader.result;
      setProgress(50);
      try {
        const res = await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentId, receiptBase64: base64Data, amount: Number(amount) || 0, month: month || new Date().toISOString().slice(0, 7), status: "支払い済み" }),
        });
        if (!res.ok) throw new Error("upload failed");
        const data = await res.json();
        setProgress(100); setUrl("saved");
        if (onUploaded) onUploaded(data);
      } catch (err) { setError(err.message || "アップロードに失敗しました"); setProgress(0); }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="ui-card" style={{ maxWidth: 600, display: "flex", flexDirection: "column", gap: 14 }}>
      <label className="ui-field">
        <span className="ui-label">金額</span>
        <span className="ui-input-affix">
          <span aria-hidden="true">¥</span>
          <input className="ui-input" type="number" inputMode="numeric" placeholder="金額" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </span>
      </label>
      <label className="ui-field">
        <span className="ui-label">画像を選択してアップロード</span>
        <input className="ui-input" type="file" accept="image/*" onChange={handleFileChange} style={{ paddingTop: 10, paddingBottom: 10 }} />
      </label>
      <div>
        <button type="button" className="ui-btn" onClick={upload} disabled={!file || !amount}>
          <Icon name="upload" size={18} />
          アップロード
        </button>
      </div>
      {progress > 0 && progress < 100 && (
        <div className="ui-field">
          <span className="ui-hint">アップロード中… {progress}%</span>
          <div className="ui-progress"><span style={{ width: `${progress}%` }} /></div>
        </div>
      )}
      {error && <div className="ui-banner ui-banner-error" role="alert"><Icon name="alert" size={18} />{error}</div>}
      {url === "saved" && <div className="ui-banner" role="status" style={{ background: "var(--success-light)", color: "var(--success)" }}><Icon name="check" size={18} />保存しました</div>}
      {preview && (
        <div>
          <Image src={preview} alt="preview" width={600} height={400} style={{ maxWidth: "100%", height: "auto", borderRadius: "var(--radius)" }} sizes="(max-width: 640px) 100vw, 600px" unoptimized />
        </div>
      )}
    </div>
  );
}
