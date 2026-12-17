/**
 * Seslendirme (TTS) butonu bileşeni — components/SpeakButton.tsx
 *
 * Props:
 *  - text: Seslendirilecek metin (zorunlu)
 *  - lang: Dil kodu (varsayılan: "ru-RU")
 *  - size: Buton boyutu ("sm" | "md", varsayılan "sm")
 *  - variant: Görüntüleme tipi ("inline" | "block", varsayılan "inline")
 *  - showLabel: "Dinle" metni gösterilsin mi (opsiyonel)
 *  - label: Özel buton etiketi (opsiyonel)
 *
 * Tıklanınca lib/tts.ts speak(text, lang) fonksiyonunu çağırır.
 * Ses çıkışını uyandırma ve okuma süresi boyunca buton üzerinde "..." gösterir.
 * Tarayıcı TTS desteklemiyorsa render edilmez.
 */

"use client";

import React, { useState, useEffect, useRef } from "react";
import { speak, isTTSSupported, initVoices, hasRussianVoice, notifyTtsFallbackIfNeeded } from "@/lib/tts";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";

export interface SpeakButtonProps {
  text: string;
  lang?: string;
  size?: "sm" | "md";
  variant?: "inline" | "block";
  showLabel?: boolean;
  label?: string;
  className?: string;
}

export function SpeakButton({
  text,
  lang = "ru-RU",
  size = "sm",
  variant = "inline",
  showLabel = false,
  label,
  className = "",
}: SpeakButtonProps) {
  const { uiLang } = useLang();
  const t = getMessages(uiLang);
  const [supported, setSupported] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const fallbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSupported(isTTSSupported());
    initVoices();
    return () => {
      if (fallbackTimeoutRef.current !== null) {
        clearTimeout(fallbackTimeoutRef.current);
      }
    };
  }, []);

  if (!supported || !text) return null;

  const clearFallbackTimer = () => {
    if (fallbackTimeoutRef.current !== null) {
      clearTimeout(fallbackTimeoutRef.current);
      fallbackTimeoutRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();

    if ((lang === "ru-RU" || lang.startsWith("ru")) && !hasRussianVoice()) {
      notifyTtsFallbackIfNeeded();
    }

    clearFallbackTimer();
    setIsActive(true);

    fallbackTimeoutRef.current = setTimeout(() => {
      fallbackTimeoutRef.current = null;
      setIsActive(false);
    }, Math.max(3000, text.length * 300));

    speak(text, lang, {
      onEnd: () => {
        clearFallbackTimer();
        setIsActive(false);
      },
      onError: () => {
        clearFallbackTimer();
        setIsActive(false);
      },
    });
  };

  return (
    <button
      type="button"
      className={`speak-btn speak-btn-${size} speak-btn-${variant} ${isActive ? "speak-btn-active" : ""} ${className}`.trim()}
      onClick={handleClick}
      aria-label={t.speak}
      title={isActive ? "..." : t.speak}
    >
      <span className="speak-btn-icon" aria-hidden="true">
        {isActive ? "..." : "🔊"}
      </span>
      {showLabel && (
        <span className="speak-btn-text">
          {isActive ? "..." : (label ?? t.listen)}
        </span>
      )}
    </button>
  );
}

export default SpeakButton;
