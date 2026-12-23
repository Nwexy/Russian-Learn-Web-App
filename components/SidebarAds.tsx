"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Coffee, ExternalLink, X } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import {
  SUPPORT_AD_URL,
  SUPPORT_AD_HANDLE,
  getSupportAdCopy,
  initSupportSession,
  trackSupportClick,
  type SupportAdCopy,
} from "@/lib/support-ad";

const AD_INTERVAL_MS = 180_000; // 3 dakika
const AD_DURATION_MS = 10_000; // 10 saniye
const STORAGE_KEY = "adsDismissed";

interface AdSlotProps {
  side: "left" | "right";
  copy: SupportAdCopy;
  onDismiss: () => void;
}

function AdSlot({ side, copy, onDismiss }: AdSlotProps) {
  const slideOffset = side === "left" ? -48 : 48;
  const sideBorder = side === "left" ? "border-r" : "border-l";

  return (
    <motion.div
      role="complementary"
      aria-label={side === "left" ? "Left support banner" : "Right support banner"}
      initial={{ opacity: 0, x: slideOffset }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: slideOffset }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={`pointer-events-auto relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-none ${sideBorder} border-[#262522]/10 bg-gradient-to-b from-[#faf8f4]/95 via-[#f4f1ea]/95 to-[#f5efe0]/95 text-[#262522] shadow-md backdrop-blur-md dark:border-amber-400/20 dark:from-[#161c2e]/95 dark:via-[#111827]/95 dark:to-[#1a1f33]/95 dark:text-slate-100 dark:shadow-lg`}
    >
      {/* Subtle warm top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-amber-400/12 to-transparent dark:from-[#FFDD00]/15"
      />

      <button
        type="button"
        onClick={onDismiss}
        aria-label={copy.closeLabel}
        title={copy.closeLabel}
        className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#5c5952] transition-colors hover:bg-[#ebe7de] hover:text-[#262522] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>

      <a
        href={SUPPORT_AD_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() =>
          trackSupportClick(side === "left" ? "sidebar_left" : "sidebar_right")
        }
        className="group relative z-10 flex h-full w-full flex-col items-center justify-between px-3.5 pb-5 pt-11 text-center no-underline"
      >
        {/* Ust QR */}
        <div className="flex w-full flex-1 items-center justify-center">
          <div className="rounded-xl bg-[#faf8f4] p-2 shadow-sm ring-1 ring-[#262522]/10 transition-transform duration-200 group-hover:scale-[1.03] dark:bg-white dark:ring-black/5">
            <img
              src="/bmc_qr.png"
              alt="Buy Me a Coffee QR Code"
              width={108}
              height={108}
              className="block h-24 w-24 object-contain xl:h-[108px] xl:w-[108px]"
            />
          </div>
        </div>

        {/* Orta Destek Icerigi */}
        <div className="my-2 flex w-full shrink-0 flex-col items-center gap-3">
          <span className="rounded-full border border-amber-700/25 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-amber-800 dark:border-[#FFDD00]/30 dark:bg-[#FFDD00]/10 dark:text-[#FFDD00]">
            {copy.badge}
          </span>

          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f5cf27] text-[#262522] shadow-sm shadow-amber-500/20 transition-transform duration-200 group-hover:scale-105 dark:bg-[#FFDD00] dark:text-slate-950 dark:shadow-md dark:shadow-[#FFDD00]/25">
            <Coffee className="h-6 w-6 stroke-[2.25]" />
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-extrabold leading-tight tracking-tight text-[#262522] dark:text-white">
              {copy.title}
            </p>
            <p className="text-[11px] leading-snug text-[#5c5952] dark:text-slate-300">
              {copy.description}
            </p>
          </div>

          <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#f5cf27] px-3 py-2 text-xs font-bold text-[#262522] shadow-sm transition-all duration-200 group-hover:bg-[#ecc214] group-hover:shadow-md dark:bg-[#FFDD00] dark:text-slate-950 dark:group-hover:bg-[#ffea4d]">
            <span>{copy.cta}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </span>

          <span className="break-all font-mono text-[10px] text-[#8a857b] dark:text-slate-400">
            {SUPPORT_AD_HANDLE}
          </span>
        </div>

        {/* Alt QR */}
        <div className="flex w-full flex-1 items-center justify-center">
          <div className="rounded-xl bg-[#faf8f4] p-2 shadow-sm ring-1 ring-[#262522]/10 transition-transform duration-200 group-hover:scale-[1.03] dark:bg-white dark:ring-black/5">
            <img
              src="/bmc_qr.png"
              alt="Buy Me a Coffee QR Code"
              width={108}
              height={108}
              className="block h-24 w-24 object-contain xl:h-[108px] xl:w-[108px]"
            />
          </div>
        </div>
      </a>
    </motion.div>
  );
}

export function SidebarAds() {
  const { uiLang } = useLang();
  const copy = getSupportAdCopy(uiLang);

  const [isVisible, setIsVisible] = useState(false);
  const [bounds, setBounds] = useState({ top: 65, bottom: 0 });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (hideTimeoutRef.current !== null) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
  }, []);

  const showAdsOnce = useCallback(() => {
    setIsVisible(true);

    if (hideTimeoutRef.current !== null) {
      clearTimeout(hideTimeoutRef.current);
    }

    hideTimeoutRef.current = setTimeout(() => {
      setIsVisible(false);
      hideTimeoutRef.current = null;
    }, AD_DURATION_MS);
  }, []);

  useEffect(() => {
    let rafId: number | null = null;

    const updateBounds = () => {
      rafId = null;
      const navbar = document.querySelector<HTMLElement>(".navbar");
      const footer = document.getElementById("app-footer");

      const top = navbar
        ? Math.max(0, Math.round(navbar.getBoundingClientRect().bottom))
        : 65;

      let bottom = 0;
      if (footer) {
        const footerTop = footer.getBoundingClientRect().top;
        if (footerTop < window.innerHeight) {
          bottom = Math.max(0, Math.round(window.innerHeight - footerTop));
        }
      }

      setBounds((prev) =>
        prev.top === top && prev.bottom === bottom ? prev : { top, bottom }
      );
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateBounds);
      }
    };

    updateBounds();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(document.body);
    }

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isVisible]);

  useEffect(() => {
    initSupportSession();
    const handleManualPreview = () => {
      showAdsOnce();
    };
    window.addEventListener("sidebar-ads:preview", handleManualPreview);

    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      dismissed = false;
    }

    if (!dismissed) {
      intervalRef.current = setInterval(() => {
        try {
          if (sessionStorage.getItem(STORAGE_KEY) === "true") {
            clearTimers();
            setIsVisible(false);
            return;
          }
        } catch {
          // sessionStorage erisilemiyorsa devam et
        }

        showAdsOnce();
      }, AD_INTERVAL_MS);
    }

    return () => {
      window.removeEventListener("sidebar-ads:preview", handleManualPreview);
      clearTimers();
    };
  }, [clearTimers, showAdsOnce]);

  const handleDismiss = useCallback(() => {
    setIsVisible(false);
    clearTimers();
    try {
      sessionStorage.setItem(STORAGE_KEY, "true");
    } catch {
      // sessionStorage yazma hatasi yoksayilir
    }
  }, [clearTimers]);

  const verticalStyle = {
    top: `${bounds.top}px`,
    bottom: `${bounds.bottom}px`,
  };

  return (
    <>
      <div
        style={verticalStyle}
        className="pointer-events-none fixed left-0 z-30 hidden w-44 lg:flex"
      >
        <AnimatePresence>
          {isVisible && (
            <AdSlot key="left-ad" side="left" copy={copy} onDismiss={handleDismiss} />
          )}
        </AnimatePresence>
      </div>

      <div
        style={verticalStyle}
        className="pointer-events-none fixed right-0 z-30 hidden w-44 lg:flex"
      >
        <AnimatePresence>
          {isVisible && (
            <AdSlot key="right-ad" side="right" copy={copy} onDismiss={handleDismiss} />
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
