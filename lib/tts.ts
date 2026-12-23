/**
 * TTS (Text-to-Speech) modülü.
 *
 * Birincil: Web Speech API (window.speechSynthesis) — yerel (offline) Rusça ses öncelikli.
 * İkincil / Yedek (Faz 12.3): ResponsiveVoice (CDN) ve önbellekli doğrudan Audio fallback.
 *
 * İyileştirmeler:
 *  - Web Audio API sessiz lead-in (primeAudioOutput): ses donanımını / Bluetooth hattını
 *    konuşma başlamadan hemen önce uyandırarak "жить" gibi kısa kelimelerde ilk hece kesilmesini önler.
 *  - Yerel (localService) Rusça ses önceliği ile ağ gecikmesi azaltılır.
 *  - Gereksiz speechSynthesis.cancel() çağrısı ve Chrome GC kesilmesi (currentUtterance) engellenir.
 *  - Kısa kelimeler için daha anlaşılır okuma hızı ve önbellekli fallback oynatma kullanılır.
 */

import { toast } from "sonner";

declare global {
  interface Window {
    responsiveVoice?: {
      speak: (
        text: string,
        voice?: string,
        parameters?: {
          pitch?: number;
          rate?: number;
          volume?: number;
          onstart?: () => void;
          onend?: () => void;
          onerror?: () => void;
        }
      ) => void;
      cancel: () => void;
      isPlaying: () => boolean;
      voiceSupport: () => boolean;
    };
    webkitAudioContext?: typeof AudioContext;
  }
}

let russianVoice: SpeechSynthesisVoice | null = null;
let isVoicesListening = false;
let voicesLoaded = false;
let voicesReadyListeners: Array<() => void> = [];
let startWatchdog: ReturnType<typeof setTimeout> | null = null;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentFallbackAudio: HTMLAudioElement | null = null;
let currentSpeakId = 0;

// Web Audio API ses çıkışı uyandırma (primer) durumu
let sharedAudioCtx: AudioContext | null = null;
let lastAudioWarmAt = 0;

// Fallback Audio önbelleği (aynı kelimeyi tekrar dinlerken 0ms ağ gecikmesi)
const FALLBACK_CACHE_MAX = 50;
const fallbackAudioCache = new Map<string, HTMLAudioElement>();

const TTS_FALLBACK_STORAGE_KEY = "ttsFallbackNotified";
const RESPONSIVE_VOICE_KEY = "FQ9r4hgY";

// ResponsiveVoice kütüphanesinin anahtar eksik hatası vermesini engelle
if (typeof window !== "undefined") {
  try {
    (window as unknown as { rvApiKey?: string }).rvApiKey = RESPONSIVE_VOICE_KEY;
  } catch {}
}

export interface SpeakOptions {
  delayMs?: number;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

/** Aktif watchdog zamanlayıcısını temizler */
function clearTimers(): void {
  if (startWatchdog !== null) {
    clearTimeout(startWatchdog);
    startWatchdog = null;
  }
}

/**
 * Metin uzunluğuna göre en net okuma hızını hesaplar.
 * "жить", "дом", "лес" gibi tek heceli/kısa kelimeler daha net duyulması için hafifçe yavaşlatılır.
 */
function getSpeechRate(text: string): number {
  const len = text.trim().length;
  if (len <= 5) return 0.78;
  if (len <= 12) return 0.85;
  return 0.9;
}

/**
 * Web Audio API ile çok kısa sessiz bir ses tamponu çalarak tarayıcı/OS/Bluetooth
 * ses çıkışını konuşma başlamadan hemen önce aktif hale getirir.
 * Bu sayede özellikle kısa kelimelerin ilk harfi/hecesi yutulmaz.
 * Asla hata fırlatmaz veya kilitlenmez.
 */
function primeAudioOutput(durationMs: number): Promise<void> {
  if (typeof window === "undefined" || durationMs <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      lastAudioWarmAt = Date.now();
      resolve();
    };

    // Maksimum bekleme güvencesi (asla takılı kalmaz)
    const hardCapTimer = setTimeout(finish, durationMs + 60);

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        clearTimeout(hardCapTimer);
        setTimeout(finish, durationMs);
        return;
      }

      if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
        sharedAudioCtx = new AudioCtx();
      }

      const ctx = sharedAudioCtx;

      const playSilence = () => {
        try {
          if (ctx.state !== "running") {
            clearTimeout(hardCapTimer);
            setTimeout(finish, Math.min(durationMs, 80));
            return;
          }
          const frameCount = Math.max(
            1,
            Math.round((ctx.sampleRate * durationMs) / 1000)
          );
          const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.onended = () => {
            clearTimeout(hardCapTimer);
            finish();
          };
          source.start(0);
        } catch {
          clearTimeout(hardCapTimer);
          setTimeout(finish, Math.min(durationMs, 80));
        }
      };

      if (ctx.state === "suspended") {
        ctx
          .resume()
          .then(playSilence)
          .catch(() => {
            clearTimeout(hardCapTimer);
            setTimeout(finish, Math.min(durationMs, 80));
          });
      } else {
        playSilence();
      }
    } catch {
      clearTimeout(hardCapTimer);
      setTimeout(finish, Math.min(durationMs, 80));
    }
  });
}

/**
 * Tarayıcının TTS desteğini kontrol eder.
 * Web Speech API veya ResponsiveVoice mevcutsa true döner.
 */
export function isTTSSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "speechSynthesis" in window || "responsiveVoice" in window;
}

/**
 * Cihazda yerel bir Rusça ses bulunup bulunmadığını kontrol eder.
 * Test / Simülasyon: URL'de ?fallback=1 veya localStorage'da forceFallbackTts="true"
 * tanımlanmışsa yerel ses yok sayılarak doğrudan ResponsiveVoice test edilebilir.
 */
export function hasRussianVoice(): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  try {
    if (
      localStorage.getItem("forceFallbackTts") === "true" ||
      new URLSearchParams(window.location.search).get("fallback") === "1"
    ) {
      return false;
    }
  } catch {}

  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices && voices.length > 0) {
      return voices.some((v) => {
        const l = (v.lang || "").toLowerCase();
        return l.includes("ru") || l.startsWith("ru");
      });
    }
    return russianVoice !== null;
  } catch {
    return false;
  }
}

/**
 * Cihazda Rusça ses paketi eksikse ve kullanıcı daha önce uyarılmadıysa
 * tek seferlik toast bildirimi gösterir ve localStorage'a kaydeder.
 */
export function notifyTtsFallbackIfNeeded(preferredLang?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem(TTS_FALLBACK_STORAGE_KEY) === "true") {
      return;
    }

    // Yerel Rusça ses mevcutsa bildirim gösterme
    if (hasRussianVoice()) {
      return;
    }

    let lang = preferredLang;
    if (!lang) {
      try {
        lang = document.documentElement.lang || "en";
      } catch {
        lang = "en";
      }
    }

    const isTr = lang.toLowerCase().startsWith("tr");
    const message = isTr
      ? "Cihazınızda Rusça ses paketi bulunamadı. Yedek ses sistemi kullanılıyor."
      : "No Russian voice pack found on your device. Fallback voice system is being used.";

    toast.info(message, {
      duration: 6000,
    });

    localStorage.setItem(TTS_FALLBACK_STORAGE_KEY, "true");
  } catch (err) {
    console.error("[TTS] Bildirim hatası:", err);
  }
}

/**
 * Tarayıcı seslerinin yüklenmesini dinler ve callback'i tetikler.
 * Sesler yüklenemezse timeoutMs sonra zaman aşımı ile callback'i çağırır.
 */
export function onVoicesReady(
  callback: () => void,
  timeoutMs: number = 800
): () => void {
  if (typeof window === "undefined") return () => {};

  if (
    voicesLoaded ||
    (window.speechSynthesis && window.speechSynthesis.getVoices().length > 0)
  ) {
    callback();
    return () => {};
  }

  let called = false;
  const once = () => {
    if (called) return;
    called = true;
    clearTimeout(fallbackTimer);
    voicesReadyListeners = voicesReadyListeners.filter((cb) => cb !== once);
    callback();
  };

  voicesReadyListeners.push(once);

  const fallbackTimer = setTimeout(once, timeoutMs);

  return () => {
    clearTimeout(fallbackTimer);
    voicesReadyListeners = voicesReadyListeners.filter((cb) => cb !== once);
  };
}

/**
 * Seslerin tarayıcıda erkenden yüklenmesini sağlar (pre-load).
 * Yerel (localService === true) Rusça sesleri bulut seslerinden önce tercih ederek
 * ağ gecikmesini ve ilk hece kesilmesini önler.
 */
export function initVoices(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const updateRussianVoice = () => {
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;

      voicesLoaded = true;

      const ruVoices = voices.filter((v) => {
        const l = (v.lang || "").toLowerCase();
        return l === "ru-ru" || l === "ru_ru" || l.startsWith("ru");
      });

      // Öncelik: yerel (offline) ru-RU -> yerel herhangi bir ru -> uzak ru-RU -> ilk ru
      const voice =
        ruVoices.find((v) => v.localService && v.lang.toLowerCase() === "ru-ru") ||
        ruVoices.find((v) => v.localService) ||
        ruVoices.find((v) => v.lang.toLowerCase() === "ru-ru") ||
        ruVoices[0] ||
        null;

      if (voice) {
        russianVoice = voice;
      }

      if (voicesReadyListeners.length > 0) {
        const listeners = [...voicesReadyListeners];
        voicesReadyListeners = [];
        listeners.forEach((cb) => {
          try {
            cb();
          } catch {}
        });
      }
    } catch {
      // Sessizce yut
    }
  };

  // İlk çağrıda sesleri almayı dene
  updateRussianVoice();

  // Tarayıcı sesleri asenkron yükleyebilir, onvoiceschanged ile dinle
  if (!isVoicesListening && typeof window.speechSynthesis !== "undefined") {
    isVoicesListening = true;
    if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
      window.speechSynthesis.onvoiceschanged = updateRussianVoice;
    }
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", updateRussianVoice);
    }
  }
}

// Modül istemci tarafında ilk import edildiğinde sesleri yüklemeyi başlat
if (typeof window !== "undefined") {
  initVoices();
}

/**
 * Yüklenmiş Rusça sesini döndürür (varsa).
 */
export function getRussianVoice(): SpeechSynthesisVoice | null {
  return russianVoice;
}

/**
 * ResponsiveVoice getvoice.php servisi üzerinden önbellekli Audio nesnesi ile oynatma yapar.
 * Aynı kelime tekrar dinlendiğinde ağ beklemesi olmadan anında çalar.
 */
export function playAudioFallback(
  text: string,
  lang: string = "ru-RU",
  opts: SpeakOptions = {},
  expectedSpeakId?: number
): boolean {
  if (typeof window === "undefined" || !text) return false;
  if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return false;

  try {
    if (currentFallbackAudio) {
      try {
        currentFallbackAudio.pause();
        currentFallbackAudio.currentTime = 0;
      } catch {}
      currentFallbackAudio = null;
    }

    const tl = lang.toLowerCase().startsWith("ru") ? "ru" : "en";
    const cacheKey = `${tl}:${text.trim()}`;
    let audio = fallbackAudioCache.get(cacheKey);

    if (!audio) {
      const url = `https://code.responsivevoice.org/getvoice.php?t=${encodeURIComponent(text)}&tl=${tl}&key=${RESPONSIVE_VOICE_KEY}`;
      audio = new Audio(url);
      audio.preload = "auto";
      if (fallbackAudioCache.size >= FALLBACK_CACHE_MAX) {
        const oldestKey = fallbackAudioCache.keys().next().value;
        if (oldestKey !== undefined) {
          fallbackAudioCache.delete(oldestKey);
        }
      }
      fallbackAudioCache.set(cacheKey, audio);
    }

    const activeAudio = audio;
    currentFallbackAudio = activeAudio;

    // Kısa kelimelerde çok hızlı geçmemesi için hafifçe yavaşlat; özel rate verildiyse onu uygula
    const defaultPlaybackRate = text.trim().length <= 5 ? 0.9 : 1.0;
    activeAudio.playbackRate =
      opts.rate !== undefined
        ? Math.max(0.5, Math.min(2.0, opts.rate))
        : defaultPlaybackRate;

    activeAudio.onplay = () => {
      if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) {
        try {
          activeAudio.pause();
          activeAudio.currentTime = 0;
        } catch {}
        return;
      }
      lastAudioWarmAt = Date.now();
      opts.onStart?.();
    };

    activeAudio.onended = () => {
      lastAudioWarmAt = Date.now();
      if (currentFallbackAudio === activeAudio) {
        currentFallbackAudio = null;
      }
      if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
      opts.onEnd?.();
    };

    activeAudio.onerror = () => {
      fallbackAudioCache.delete(cacheKey);
      if (currentFallbackAudio === activeAudio) {
        currentFallbackAudio = null;
      }
      if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
      opts.onError?.();
    };

    const startPlayback = () => {
      if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
      try {
        activeAudio.currentTime = 0;
      } catch {}
      activeAudio.play().catch((err) => {
        if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
        console.error("[TTS] Audio fallback oynatma hatası:", err);
        opts.onError?.();
      });
    };

    // Zaten tamponlanmışsa hemen çal; değilse ilk hecenin kesilmemesi için canplay bekle
    if (activeAudio.readyState >= 3) {
      startPlayback();
    } else {
      let played = false;
      const triggerOnce = () => {
        if (played) return;
        played = true;
        clearTimeout(readyTimeout);
        activeAudio.removeEventListener("canplaythrough", triggerOnce);
        activeAudio.removeEventListener("canplay", triggerOnce);
        startPlayback();
      };
      const readyTimeout = setTimeout(triggerOnce, 1200);
      activeAudio.addEventListener("canplaythrough", triggerOnce, { once: true });
      activeAudio.addEventListener("canplay", triggerOnce, { once: true });
      try {
        activeAudio.load();
      } catch {}
    }

    return true;
  } catch (err) {
    console.error("[TTS] Audio fallback başlatılamadı:", err);
    opts.onError?.();
    return false;
  }
}

/**
 * ResponsiveVoice üzerinden metni seslendirir.
 * Kütüphane henüz hazır değilse, hata verirse veya zaman aşımına uğrarsa
 * önbellekli Audio fallback'e geçer.
 */
export function speakWithResponsiveVoice(
  text: string,
  lang: string = "ru-RU",
  opts: SpeakOptions = {},
  expectedSpeakId?: number
): boolean {
  if (typeof window === "undefined") return false;
  if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return false;

  const rv = window.responsiveVoice;
  if (!rv || typeof rv.speak !== "function") {
    return playAudioFallback(text, lang, opts, expectedSpeakId);
  }

  try {
    if (rv.isPlaying && rv.isPlaying()) {
      rv.cancel();
    }
  } catch {}

  const isRu = lang.toLowerCase().includes("ru");
  const voiceName = isRu ? "Russian Female" : "UK English Female";
  const rate =
    opts.rate !== undefined
      ? Math.max(0.5, Math.min(1.5, opts.rate))
      : text.trim().length <= 5
        ? 0.8
        : 0.9;
  let rvStarted = false;

  if (startWatchdog !== null) {
    clearTimeout(startWatchdog);
    startWatchdog = null;
  }

  // ResponsiveVoice hiç başlamazsa 2.5sn sonra önbellekli Audio fallback ile kurtar
  startWatchdog = setTimeout(() => {
    startWatchdog = null;
    if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
    if (rvStarted || (rv.isPlaying && rv.isPlaying())) return;
    try {
      rv.cancel();
    } catch {}
    playAudioFallback(text, lang, opts, expectedSpeakId);
  }, 2500);

  try {
    rv.speak(text, voiceName, {
      rate,
      onstart: () => {
        if (startWatchdog !== null) {
          clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) {
          try {
            rv.cancel();
          } catch {}
          return;
        }
        rvStarted = true;
        lastAudioWarmAt = Date.now();
        opts.onStart?.();
      },
      onend: () => {
        if (startWatchdog !== null) {
          clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        lastAudioWarmAt = Date.now();
        if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
        opts.onEnd?.();
      },
      onerror: () => {
        if (startWatchdog !== null) {
          clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        // İptal edildiyse veya konuşma zaten başladıysa ikinci sesi kesinlikle devreye sokma
        if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return;
        if (rvStarted) {
          opts.onError?.();
          return;
        }
        // ResponsiveVoice başlamadan gerçek hata verirse doğrudan Audio fallback ile kurtar
        playAudioFallback(text, lang, opts, expectedSpeakId);
      },
    });
    return true;
  } catch (err) {
    if (startWatchdog !== null) {
      clearTimeout(startWatchdog);
      startWatchdog = null;
    }
    if (expectedSpeakId !== undefined && expectedSpeakId !== currentSpeakId) return false;
    console.error("[TTS] ResponsiveVoice hatası, Audio fallback deneniyor:", err);
    return playAudioFallback(text, lang, opts, expectedSpeakId);
  }
}

/**
 * Verilen metni sesli okur.
 *
 * @param text - Okunacak metin
 * @param lang - BCP-47 dil kodu (varsayılan: "ru-RU")
 * @param options - İsteğe bağlı gecikme veya callback seçenekleri
 *
 * Çalışma Mantığı:
 *  1. Aktif konuşma varsa temiz şekilde iptal eder (boşta iken gereksiz cancel() çağrısı yapmaz).
 *  2. Web Audio API ile kısa bir sessiz lead-in (uyandırma) çalarak ses donanımını açar ve
 *     özellikle "жить" gibi kısa kelimelerde ilk hecenin kesilmesini engeller.
 *  3. Yerel (offline) Rusça ses varsa düşük gecikmeyle Web Speech API kullanır;
 *     yoksa veya ses motoru takılırsa yedek ses sistemine geçer.
 */
export function speak(
  text: string,
  lang: string = "ru-RU",
  options?: SpeakOptions | number
): void {
  if (!text) return;

  const trimmedText = text.trim();
  if (!trimmedText) return;

  const opts: SpeakOptions =
    typeof options === "number" ? { delayMs: options } : options || {};

  // Yeni konuşma oturumu başlat — iptal edilen eski konuşmaların fallback tetiklemesini önler
  const mySpeakId = ++currentSpeakId;

  // Ses henüz hafızaya alınmadıysa tekrar dene
  if (!russianVoice) {
    initVoices();
  }

  // Önceki zamanlayıcıları ve watchdog'u temizle
  clearTimers();
  currentUtterance = null;

  let cancelledNative = false;

  if (typeof window !== "undefined") {
    if ("speechSynthesis" in window) {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        // Yalnızca gerçekten konuşma/kuyruk varsa cancel() çağır (boşta cancel() Chrome'u geciktirir)
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          cancelledNative = true;
        }
      } catch {}
    }

    if (window.responsiveVoice) {
      try {
        if (
          typeof window.responsiveVoice.isPlaying !== "function" ||
          window.responsiveVoice.isPlaying()
        ) {
          window.responsiveVoice.cancel();
        }
      } catch {}
    }

    if (currentFallbackAudio) {
      try {
        currentFallbackAudio.pause();
        currentFallbackAudio.currentTime = 0;
      } catch {}
      currentFallbackAudio = null;
    }
  }

  // Kısa kelimelerde (<= 5 karakter) ve ses çıkışı uykudayken (> 3sn boşta)
  // ilk hece yutulmasın diye uyarlanabilir kısa sessiz lead-in hesapla
  const isShortWord = trimmedText.length <= 5;
  const isAudioCold = Date.now() - lastAudioWarmAt > 3000;
  const autoLeadInMs = isAudioCold
    ? isShortWord
      ? 180
      : 140
    : Math.max(cancelledNative ? 85 : 0, isShortWord ? 110 : 50);

  const effectiveLeadInMs =
    opts.delayMs !== undefined ? Math.max(opts.delayMs, autoLeadInMs) : autoLeadInMs;

  const doSpeak = () => {
    if (mySpeakId !== currentSpeakId) return;

    const isRu = lang === "ru-RU" || lang.toLowerCase().startsWith("ru");

    // Yerel Rusça ses paketi yoksa doğrudan ResponsiveVoice yedeğine git
    if (isRu && !hasRussianVoice()) {
      notifyTtsFallbackIfNeeded();
      const started = speakWithResponsiveVoice(trimmedText, lang, opts, mySpeakId);
      if (started) return;
    }

    // Yerel Web Speech API ile oynatmayı dene
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(trimmedText);
        // Chrome GC bug'ına karşı aktif utterance referansını modül kapsamında tut
        currentUtterance = utterance;

        if (russianVoice && isRu) {
          utterance.voice = russianVoice;
        } else {
          try {
            const voices = window.speechSynthesis.getVoices();
            const langPrefix = lang.split("-")[0].toLowerCase();
            const matchingVoices = voices.filter((v) =>
              (v.lang || "").toLowerCase().startsWith(langPrefix)
            );
            const match =
              matchingVoices.find(
                (v) => v.localService && v.lang.toLowerCase() === lang.toLowerCase()
              ) ||
              matchingVoices.find((v) => v.localService) ||
              matchingVoices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
              matchingVoices[0];
            if (match) {
              utterance.voice = match;
            }
          } catch {
            // Tarayıcı varsayılanı kullanılır
          }
        }

        utterance.lang = lang;
        utterance.rate =
          opts.rate !== undefined
            ? Math.max(0.5, Math.min(2.0, opts.rate))
            : getSpeechRate(trimmedText);

        let utteranceStarted = false;

        // Tarayıcı motoru yanıt vermezse (örn. uzak ses takılırsa) takılı kalmayı önle
        startWatchdog = setTimeout(() => {
          startWatchdog = null;
          if (mySpeakId !== currentSpeakId) return;
          if (utteranceStarted || window.speechSynthesis.speaking) return;

          currentUtterance = null;
          try {
            window.speechSynthesis.cancel();
          } catch {}
          const fallbackStarted = speakWithResponsiveVoice(
            trimmedText,
            lang,
            opts,
            mySpeakId
          );
          if (!fallbackStarted) {
            opts.onError?.();
          }
        }, 2200);

        utterance.onstart = () => {
          if (startWatchdog !== null) {
            clearTimeout(startWatchdog);
            startWatchdog = null;
          }
          if (mySpeakId !== currentSpeakId) return;
          utteranceStarted = true;
          lastAudioWarmAt = Date.now();
          opts.onStart?.();
        };

        utterance.onend = () => {
          if (startWatchdog !== null) {
            clearTimeout(startWatchdog);
            startWatchdog = null;
          }
          if (currentUtterance === utterance) {
            currentUtterance = null;
          }
          lastAudioWarmAt = Date.now();
          if (mySpeakId !== currentSpeakId) return;
          opts.onEnd?.();
        };

        utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
          if (startWatchdog !== null) {
            clearTimeout(startWatchdog);
            startWatchdog = null;
          }
          if (currentUtterance === utterance) {
            currentUtterance = null;
          }
          // Başka bir konuşma bunu iptal ettiyse veya tarayıcı canceled/interrupted fırlattıysa
          // ya da ses zaten başladıysa ikinci (yedek) sesi kesinlikle çalma!
          if (
            mySpeakId !== currentSpeakId ||
            event?.error === "canceled" ||
            event?.error === "interrupted" ||
            utteranceStarted
          ) {
            return;
          }

          // Yalnızca yerel TTS başlamadan gerçek hata verirse ResponsiveVoice yedeğine geç
          notifyTtsFallbackIfNeeded();
          const fallbackStarted = speakWithResponsiveVoice(
            trimmedText,
            lang,
            opts,
            mySpeakId
          );
          if (!fallbackStarted) {
            opts.onError?.();
          }
        };

        window.speechSynthesis.speak(utterance);
        return;
      } catch (err) {
        currentUtterance = null;
        console.error("[TTS] SpeechSynthesis hatası, yedek deneniyor:", err);
      }
    }

    // SpeechSynthesis bulunamadıysa veya fırlattıysa ResponsiveVoice yedeğini dene
    if (mySpeakId !== currentSpeakId) return;
    notifyTtsFallbackIfNeeded();
    const fallbackOk = speakWithResponsiveVoice(trimmedText, lang, opts, mySpeakId);
    if (!fallbackOk) {
      opts.onError?.();
    }
  };

  const launchAfterVoices = () => {
    if (mySpeakId !== currentSpeakId) return;
    const needsVoiceWait =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      !voicesLoaded &&
      window.speechSynthesis.getVoices().length === 0;

    if (needsVoiceWait) {
      onVoicesReady(() => {
        if (mySpeakId !== currentSpeakId) return;
        doSpeak();
      }, 250);
    } else {
      doSpeak();
    }
  };

  // Ses çıkışını sessiz tamponla uyandır, hemen ardından konuşmayı başlat
  if (effectiveLeadInMs > 0) {
    primeAudioOutput(effectiveLeadInMs).then(() => {
      if (mySpeakId !== currentSpeakId) return;
      launchAfterVoices();
    });
  } else {
    launchAfterVoices();
  }
}
