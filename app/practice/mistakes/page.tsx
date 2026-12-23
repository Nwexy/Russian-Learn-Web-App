/**
 * Yanlışlarım sayfası — /practice/mistakes
 * Yanlış yapılan soruları sırayla tekrar sorar.
 * Doğru cevap → kayıt silinir. Yanlış → kayıt güncellenir.
 */

"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { db } from "@/lib/db";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { getAllMistakes, removeMistake, recordMistake } from "@/lib/mistakes";
import {
  getHighlightedTranslation,
  compareRussianAnswer,
  compareDictationAnswer,
  countDictationWords,
} from "@/lib/exercises";
import type { AnswerWarningKind, DictationCheckResult } from "@/lib/exercises";
import { isVerbItem, getAcceptedBasePhraseForPronounExpression } from "@/lib/verb-conjugation";
import { getAllUnits, getUnitById, getUnitTitle } from "@/lib/content";
import { speak, isTTSSupported, initVoices } from "@/lib/tts";
import { PronunciationText } from "@/components/pronunciation-text";
import { shouldShowPronunciation, renderHighlightedText, renderSentenceWithBlank, renderMcHint, renderAnswerWarningDiff, renderSignDiff } from "@/lib/exercises-ui";
import { SpeakButton } from "@/components/SpeakButton";
import { WordBankDnd } from "@/components/WordBankDnd";
import { WordGrammarTableButton } from "@/components/WordGrammarTableButton";
import { Mic, Volume1, Volume2, BookOpen, SkipForward } from "lucide-react";
import {
  isSpeechRecognitionSupported,
  recognizeSpeech,
  stopSpeechRecognition,
  compareRussianSpeech,
} from "@/lib/speech";
import type { Mistake, Item, WordToken, Lang } from "@/types";

type Phase = "active" | "result" | "empty";

/** Çeviri diline göre kelimenin anlamını döndürür (fallback ile) */
function getMeaning(item: Item, lang: Lang): string {
  const primary = lang === "tr" ? item.tr : item.en;
  const fallback = lang === "tr" ? item.en : item.tr;
  return primary || fallback || "";
}


export default function MistakesPage() {
  const { uiLang, translationLang, showPronunciation } = useLang();
  const t = getMessages(uiLang);

  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [initialMistakes, setInitialMistakes] = useState<Mistake[]>([]);
  const [itemsMap, setItemsMap] = useState<Map<string, Item>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [phase, setPhase] = useState<Phase>("empty");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [totalAsked, setTotalAsked] = useState(0);
  const [ttsSupported, setTtsSupported] = useState(true);

  // Ortak input state
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [warningKind, setWarningKind] = useState<AnswerWarningKind | null>(null);
  const [isGrammarMistake, setIsGrammarMistake] = useState(false);
  const [isSkipped, setIsSkipped] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // MC state
  const [mcSelected, setMcSelected] = useState<number | null>(null);

  // Speaking state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speakingListening, setSpeakingListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Word Bank state
  const [wbBankTokens, setWbBankTokens] = useState<WordToken[]>([]);
  const [wbSelectedTokens, setWbSelectedTokens] = useState<WordToken[]>([]);

  // Dictation state
  const [dictResult, setDictResult] = useState<DictationCheckResult | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const speakingAbortedRef = useRef<boolean>(false);

  /** Soruyu hazırla */
  const initQuestion = (idx: number, list: Mistake[]) => {
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    setSpeakingListening(false);
    setSpeechError(null);
    setAnswer("");
    setRevealed(false);
    setIsCorrect(null);
    setWarningKind(null);
    setIsGrammarMistake(false);
    setIsSkipped(false);
    setFeedbackMsg("");
    setMcSelected(null);
    setDictResult(null);

    const m = list[idx];
    if (m && m.exerciseType === "listening" && isTTSSupported()) {
      const qd = m.questionData || {};
      const wordToSpeak = (qd.correctWord as string) || m.correctAnswer;
      if (wordToSpeak) {
        speak(wordToSpeak);
      }
    }

    if (m && m.exerciseType === "dictation" && isTTSSupported()) {
      const qd = m.questionData || {};
      const sentenceToSpeak = (qd.targetSentence as string) || m.correctAnswer;
      if (sentenceToSpeak) {
        speak(sentenceToSpeak);
      }
    }

    if (m && m.exerciseType === "wordBank") {
      const qd = m.questionData || {};
      const words =
        Array.isArray(qd.shuffledWords) && qd.shuffledWords.length > 0
          ? (qd.shuffledWords as string[])
          : Array.isArray(qd.targetWords) && qd.targetWords.length > 0
          ? (qd.targetWords as string[])
          : m.correctAnswer
          ? m.correctAnswer.split(/\s+/).filter(Boolean)
          : [];
      setWbBankTokens(words.map((w, i) => ({ id: `m-wb-${idx}-${i}-${w}`, word: w })));
      setWbSelectedTokens([]);
    } else {
      setWbBankTokens([]);
      setWbSelectedTokens([]);
    }
  };

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const all = await getAllMistakes();
        setMistakes(all);
        setInitialMistakes(all);
        setTotalAsked(all.length);

        // Güvenli öğe haritası oluştur (statik üniteler + Dexie items birleşimi)
        const map = new Map<string, Item>();
        for (const u of getAllUnits()) {
          const unitData = getUnitById(u.id);
          for (const raw of unitData?.items || []) {
            map.set(raw.id, {
              id: raw.id,
              unitId: u.id,
              type: raw.type,
              ru: raw.ru,
              tr: raw.tr,
              en: raw.en,
              exampleRu: raw.exampleRu,
              exampleTr: raw.exampleTr,
              exampleEn: raw.exampleEn,
              pronunciationEn: raw.pronunciationEn,
              numberValue: raw.numberValue,
              hexCode: raw.hexCode,
              tags: raw.tags,
            });
          }
        }
        const allItems = await db.items.toArray();
        allItems.forEach((i) => map.set(i.id, i));
        setItemsMap(map);

        setTtsSupported(isTTSSupported());
        initVoices();
        setSpeechSupported(isSpeechRecognitionSupported());

        if (all.length > 0) {
          setPhase("active");
          setCurrentIndex(0);
          initQuestion(0, all);
        } else {
          setPhase("empty");
        }
      } catch (err) {
        console.error("MistakesPage load error:", err);
        setPhase("empty");
      } finally {
        setIsLoading(false);
      }
    }
    load();
    return () => {
      stopSpeechRecognition();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Sonraki soruya geç */
  const nextQuestion = async () => {
    stopSpeechRecognition();
    const nextIdx = currentIndex + 1;
    if (nextIdx >= initialMistakes.length) {
      try {
        const fresh = await getAllMistakes();
        setMistakes(fresh);
      } catch {}
      setPhase("result");
    } else {
      setCurrentIndex(nextIdx);
      initQuestion(nextIdx, initialMistakes);
      setTimeout(() => {
        if (initialMistakes[nextIdx]?.exerciseType === "dictation") {
          textareaRef.current?.focus();
        } else {
          inputRef.current?.focus();
        }
      }, 50);
    }
  };

  /** Cevabı kontrol et */
  const checkAnswer = async (
    userAns: string,
    correctAns: string,
    mistake: Mistake,
    acceptedBaseWord?: string
  ) => {
    const isRussianTyping =
      mistake.exerciseType === "fillBlank" ||
      mistake.exerciseType === "listening" ||
      /[а-яА-ЯёЁ]/.test(correctAns);

    const linkedItem =
      itemsMap.get(mistake.itemId) || (mistake.questionData?.item as Item | undefined);

    const allowConjugationTolerance = mistake.exerciseType === "fillBlank";
    let resolvedBaseWord: string | undefined;
    if (allowConjugationTolerance) {
      resolvedBaseWord =
        acceptedBaseWord || (mistake.questionData?.acceptedBaseWord as string | undefined);
      if (!resolvedBaseWord) {
        const fromPhrase = getAcceptedBasePhraseForPronounExpression(correctAns);
        if (fromPhrase) {
          resolvedBaseWord = fromPhrase;
        } else if (
          linkedItem &&
          isVerbItem(linkedItem) &&
          correctAns.trim().toLowerCase() !== linkedItem.ru.trim().toLowerCase()
        ) {
          resolvedBaseWord = linkedItem.ru;
        }
      }
    }

    const {
      isCorrect: correct,
      warningKind: kind,
      isGrammarMistake: grammarMistake,
    } = isRussianTyping
      ? compareRussianAnswer(userAns, correctAns, resolvedBaseWord, linkedItem)
      : {
          isCorrect: userAns.trim().toLowerCase() === correctAns.trim().toLowerCase(),
          warningKind: null as AnswerWarningKind | null,
          isGrammarMistake: false,
        };

    setIsCorrect(correct);
    setWarningKind(kind);
    setIsGrammarMistake(grammarMistake);
    setRevealed(true);

    if (correct) {
      setScore((s) => s + 1);
      setFeedbackMsg(
        kind === "conjugation"
          ? t.mistakeFixedWithConjugationWarning
          : kind === "sign"
            ? t.mistakeFixedWithSignWarning
            : t.mistakeFixed
      );
      if (mistake.id) {
        try {
          await removeMistake(mistake.id);
        } catch (err) {
          console.error("removeMistake error:", err);
        }
      }
    } else {
      setFeedbackMsg(
        `${grammarMistake ? t.mistakeNotQuite : t.mistakeStillWrong} — ${t.showCorrect}: ${correctAns}`
      );
      try {
        await recordMistake({
          exerciseType: mistake.exerciseType,
          itemId: mistake.itemId,
          questionData: mistake.questionData || {},
          userAnswer: userAns.trim(),
          correctAnswer: correctAns,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
  };

  /** Word Bank kontrol */
  const handleWbPickWord = (token: WordToken) => {
    if (revealed) return;
    setWbBankTokens((prev) => prev.filter((t) => t.id !== token.id));
    setWbSelectedTokens((prev) => [...prev, token]);
  };

  const handleWbUnpickWord = (token: WordToken) => {
    if (revealed) return;
    setWbSelectedTokens((prev) => prev.filter((t) => t.id !== token.id));
    setWbBankTokens((prev) => [...prev, token]);
  };

  const handleWbCheck = async () => {
    if (revealed) return;
    const m = initialMistakes[currentIndex];
    if (!m) return;
    const qd = m.questionData || {};
    const targetWords: string[] =
      Array.isArray(qd.targetWords) && qd.targetWords.length > 0
        ? (qd.targetWords as string[])
        : m.correctAnswer
        ? m.correctAnswer.split(/\s+/).filter(Boolean)
        : [];
    const selectedWords = wbSelectedTokens.map((t) => t.word);
    const correct =
      selectedWords.length === targetWords.length &&
      selectedWords.every((w, i) => w.toLowerCase() === targetWords[i]?.toLowerCase());

    setIsCorrect(correct);
    setRevealed(true);

    const userAns = selectedWords.join(" ");
    const correctAns = (qd.targetSentence as string) || m.correctAnswer || targetWords.join(" ");

    if (correct) {
      setScore((s) => s + 1);
      setFeedbackMsg(t.mistakeFixed);
      if (m.id) {
        try {
          await removeMistake(m.id);
        } catch (err) {
          console.error("removeMistake error:", err);
        }
      }
    } else {
      setFeedbackMsg(`${t.mistakeStillWrong} — ${t.showCorrect}: ${correctAns}`);
      try {
        await recordMistake({
          exerciseType: m.exerciseType,
          itemId: m.itemId,
          questionData: m.questionData || {},
          userAnswer: userAns,
          correctAnswer: correctAns,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
  };

  /* ========================================
     RENDER — Yükleniyor (Spinner)
     ======================================== */
  if (isLoading) {
    return (
      <div className="page-container flex flex-col items-center justify-center min-h-[50vh]">
        <div className="w-10 h-10 border-4 border-accent/20 border-t-accent rounded-full animate-spin mb-4" />
        <p className="text-sm text-muted-foreground font-medium">
          {uiLang === "tr" ? "Yükleniyor..." : "Loading..."}
        </p>
      </div>
    );
  }

  /* ========================================
     RENDER — Yanlış Yok / Boş Durum
     ======================================== */
  if (phase === "empty" || (initialMistakes.length === 0 && !isLoading)) {
    return (
      <div className="page-container">
        <Link href="/" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {uiLang === "tr" ? "Ana Sayfaya Dön" : "Back to Home"}
        </Link>

        <div className="empty-state">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-foreground mb-2">
            {uiLang === "tr" ? "Yanlışın yok, harika!" : "No mistakes, great!"}
          </h2>
          <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
            {uiLang === "tr"
              ? "Tüm soruları doğru çözdün veya henüz kayıtlı yanlışın bulunmuyor."
              : "You have answered all questions correctly or have no recorded mistakes."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/" className="practice-btn practice-btn-primary">
              {uiLang === "tr" ? "Ana Sayfaya Dön" : "Back to Home"}
            </Link>
            <Link href="/practice" className="practice-btn practice-btn-secondary">
              {t.practice}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================
     RENDER — Sonuç ekranı
     ======================================== */
  if (phase === "result") {
    const remaining = mistakes.length;
    const pct = totalAsked > 0 ? Math.round((score / totalAsked) * 100) : 0;

    return (
      <div className="page-container">
        <div className="practice-result">
          <h2 className="practice-result-title">{t.exerciseComplete}</h2>
          <p className="practice-result-score">
            {t.yourScore}: {score} / {totalAsked} ({pct}%)
          </p>
          {remaining > 0 ? (
            <p className="practice-result-score">
              {remaining} {t.mistakesRemaining}
            </p>
          ) : (
            <p className="practice-result-score text-emerald-500 font-semibold">
              {uiLang === "tr" ? "Tüm yanlışlarını düzelttin, tebrikler!" : "All mistakes fixed, congratulations!"}
            </p>
          )}
          <div className="practice-result-actions">
            {remaining > 0 && (
              <button
                className="practice-btn practice-btn-primary"
                onClick={async () => {
                  setIsLoading(true);
                  try {
                    const fresh = await getAllMistakes();
                    setMistakes(fresh);
                    setInitialMistakes(fresh);
                    setTotalAsked(fresh.length);
                    setScore(0);
                    setCurrentIndex(0);
                    if (fresh.length > 0) {
                      setPhase("active");
                      initQuestion(0, fresh);
                    } else {
                      setPhase("empty");
                    }
                  } catch (err) {
                    console.error("Retry mistakes error:", err);
                    setPhase("empty");
                  } finally {
                    setIsLoading(false);
                  }
                }}
              >
                {t.tryAgain}
              </button>
            )}
            <Link href="/" className="practice-btn practice-btn-primary">
              {uiLang === "tr" ? "Ana Sayfaya Dön" : "Back to Home"}
            </Link>
            <Link href="/practice" className="practice-btn practice-btn-secondary">
              {t.practice}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================
     RENDER — Aktif soru
     ======================================== */
  if (currentIndex >= initialMistakes.length) {
    setPhase("result");
    return null;
  }

  const mistake = initialMistakes[currentIndex];
  if (!mistake) return null;

  const qd = mistake.questionData || {};
  const currentItem = itemsMap.get(mistake.itemId);
  const currentUnit = currentItem?.unitId ? getUnitById(currentItem.unitId) : undefined;

  /** Soruyu geç (Skip) — tüm Mistakes modlarında geçerli */
  const handleSkip = async () => {
    if (revealed) return;

    // Mikrofon dinlemesi varsa temizle
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    setSpeakingListening(false);
    setSpeechError(null);

    // Input ve seçimleri sıfırla
    setAnswer("");
    setMcSelected(null);

    if (mistake.exerciseType === "wordBank") {
      const words =
        Array.isArray(qd.shuffledWords) && qd.shuffledWords.length > 0
          ? (qd.shuffledWords as string[])
          : Array.isArray(qd.targetWords) && qd.targetWords.length > 0
          ? (qd.targetWords as string[])
          : mistake.correctAnswer
          ? mistake.correctAnswer.split(/\s+/).filter(Boolean)
          : [];
      setWbSelectedTokens([]);
      setWbBankTokens(
        words.map((w, i) => ({ id: `m-wb-skip-${currentIndex}-${i}-${w}`, word: w }))
      );
    }

    let correctAns = mistake.correctAnswer;
    if (mistake.exerciseType === "multipleChoice") {
      const opts = Array.isArray(qd.options) ? (qd.options as string[]) : [];
      const idx = typeof qd.correctIndex === "number" ? qd.correctIndex : 0;
      correctAns = opts[idx] || mistake.correctAnswer;
    } else if (mistake.exerciseType === "fillBlank" || mistake.exerciseType === "listening") {
      correctAns = (qd.correctWord as string) || mistake.correctAnswer;
    } else if (mistake.exerciseType === "matching") {
      correctAns = (qd.translation as string) || mistake.correctAnswer;
    } else if (mistake.exerciseType === "speaking") {
      correctAns = (qd.targetText as string) || currentItem?.ru || mistake.correctAnswer;
    } else if (mistake.exerciseType === "wordBank") {
      correctAns = (qd.targetSentence as string) || mistake.correctAnswer;
    } else if (mistake.exerciseType === "dictation") {
      correctAns = (qd.targetSentence as string) || currentItem?.exampleRu || mistake.correctAnswer;
      const linkedItem = currentItem || (qd.item as Item | undefined);
      setDictResult(compareDictationAnswer("", correctAns, linkedItem));
    }

    setIsSkipped(true);
    setIsCorrect(false);
    setRevealed(true);
    setFeedbackMsg(`${t.skipped} (${t.mistakeStillWrong}) — ${t.showCorrect}: ${correctAns}`);

    try {
      await recordMistake({
        exerciseType: mistake.exerciseType,
        itemId: mistake.itemId,
        questionData: mistake.questionData || {},
        userAnswer: "",
        correctAnswer: correctAns,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
  };

  const renderFlashcardUnitBadge = () =>
    currentUnit ? (
      <span className="absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25 max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-2rem)]">
        <BookOpen className="w-3.5 h-3.5 shrink-0" />
        <span className="px-1.5 py-0.5 rounded bg-accent/15 text-[10px] font-bold leading-none shrink-0">
          {currentUnit.level}
        </span>
        <span className="truncate">{getUnitTitle(currentUnit, uiLang)}</span>
      </span>
    ) : null;

  const questionHeader = (typeLabel: string) => (
    <>
      <div className="practice-progress-row gap-2">
        <span className="review-progress shrink-0">{currentIndex + 1} / {totalAsked}</span>
        <div className="flex items-center justify-end gap-2 min-w-0">
          <span className="practice-type-badge truncate">{t.myMistakes} — {typeLabel}</span>
          {!revealed && (
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors cursor-pointer shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{t.skip}</span>
            </button>
          )}
        </div>
      </div>
      <div className="review-progress-bar">
        <div className="review-progress-fill" style={{ width: `${(currentIndex / totalAsked) * 100}%` }} />
      </div>
    </>
  );

  const renderFeedbackMeaning = (
    item?: Item,
    fallbackRu?: string,
    fallbackTranslation?: string
  ) => {
    const ruText = item?.ru || fallbackRu || "";
    const meaningText = item
      ? getMeaning(item, translationLang)
      : fallbackTranslation || "";
    if (!ruText || !meaningText) return null;
    return (
      <span className="feedback-meaning">
        {" "} — {ruText} {t.meaningEquals} {meaningText}
      </span>
    );
  };

  /* --- Çoktan Seçmeli --- */
  if (mistake.exerciseType === "multipleChoice") {
    const options = Array.isArray(qd.options) ? (qd.options as string[]) : [mistake.correctAnswer];
    const correctIdx = typeof qd.correctIndex === "number" ? qd.correctIndex : 0;
    const question = (qd.question as string) || currentItem?.ru || mistake.correctAnswer;
    const isSentenceBlank = qd.variant === "sentenceBlank";
    const hint = (qd.hint as string) || "";
    const ruQuestion = qd.direction !== "target-to-ru" || isSentenceBlank;

    const handleSelect = async (idx: number) => {
      if (revealed) return;
      setMcSelected(idx);
      await checkAnswer(options[idx] || "", options[correctIdx] || mistake.correctAnswer, mistake);
    };

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.multipleChoice)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          <div className={ruQuestion ? "flashcard-ru" : "flashcard-ru flashcard-target"} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>
              {isSentenceBlank
                ? renderSentenceWithBlank(
                    question,
                    revealed,
                    mcSelected === correctIdx,
                    options[correctIdx],
                    mcSelected !== null && mcSelected !== correctIdx ? options[mcSelected] : undefined
                  )
                : question}
            </span>
            {ruQuestion && (
              <SpeakButton
                text={
                  isSentenceBlank && revealed
                    ? question.replace(/_{2,}/g, options[correctIdx])
                    : question
                }
                size="sm"
              />
            )}
          </div>
          {isSentenceBlank && hint && (
            <p className="practice-hint">
              {renderMcHint(hint, revealed, mcSelected === correctIdx)}
            </p>
          )}
          {!isSentenceBlank && ruQuestion && currentItem && shouldShowPronunciation(revealed) && (
            <PronunciationText item={currentItem} />
          )}
          <p className="practice-instruction">
            {isSentenceBlank ? t.chooseAnswer : ruQuestion ? t.chooseAnswer : t.chooseRussian}
          </p>
        </div>

        <div className="mc-options">
          {options.map((opt, idx) => {
            let cls = "mc-option";
            if (revealed) {
              if (idx === correctIdx) cls += " mc-option-correct";
              else if (idx === mcSelected) cls += " mc-option-wrong";
            }
            return (
              <button key={idx} className={cls} onClick={() => handleSelect(idx)} disabled={revealed}>
                {opt}
              </button>
            );
          })}
        </div>

        {revealed && (
          <div className="practice-feedback">
            <div>
              <span className={isCorrect ? "feedback-correct" : "feedback-wrong"}>
                {feedbackMsg}
              </span>
              {renderFeedbackMeaning(
                currentItem,
                ruQuestion ? question : options[correctIdx],
                ruQuestion ? options[correctIdx] : question
              )}
              {currentItem && shouldShowPronunciation(revealed) && (
                <PronunciationText item={currentItem} className="pronunciation-inline" />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* --- Boşluk Doldurma --- */
  if (mistake.exerciseType === "fillBlank") {
    const sentence = (qd.sentenceWithBlank as string) || mistake.correctAnswer;
    const correctWord = (qd.correctWord as string) || mistake.correctAnswer;
    const fullTranslation =
      (qd.fullTranslation as string) ||
      (currentItem ? getHighlightedTranslation(currentItem, translationLang) : (qd.hint as string ? `{${qd.hint}}` : ""));

    const handleCheck = async () => {
      if (revealed) return;
      await checkAnswer(answer, correctWord, mistake);
    };

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.fillBlank)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>
              {renderSentenceWithBlank(
                sentence,
                revealed,
                isCorrect,
                correctWord,
                answer,
                warningKind,
                isGrammarMistake
              )}
            </span>
            <SpeakButton
              text={revealed ? sentence.replace(/_{2,}/g, correctWord) : sentence}
              size="sm"
            />
          </div>
          {currentItem && shouldShowPronunciation(revealed) && <PronunciationText item={currentItem} />}
          {fullTranslation && (
            <p className="practice-hint">
              {renderHighlightedText(fullTranslation, revealed)}
            </p>
          )}
        </div>

        <div className="practice-input-row">
          <input
            ref={inputRef}
            type="text"
            className={`practice-input${
              revealed && warningKind
                ? " practice-input-warning"
                : revealed && isGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !revealed) handleCheck(); }}
            placeholder={t.typeYourAnswer}
            disabled={revealed}
            autoFocus
          />
          {!revealed && (
            <button className="practice-btn practice-btn-primary" onClick={handleCheck}>
              {t.check}
            </button>
          )}
        </div>

        {revealed && (
          <div className="practice-feedback">
            <div>
              <span
                className={
                  isCorrect
                    ? warningKind
                      ? "feedback-warning"
                      : "feedback-correct"
                    : isGrammarMistake
                      ? "feedback-not-quite"
                      : "feedback-wrong"
                }
              >
                {feedbackMsg}
              </span>
              {isCorrect && warningKind && (
                <div className="mt-1 text-sm">
                  {renderAnswerWarningDiff(answer, correctWord, warningKind)}
                </div>
              )}
              {renderFeedbackMeaning(currentItem, correctWord, qd.hint as string)}
              {currentItem && shouldShowPronunciation(revealed) && (
                <PronunciationText item={currentItem} className="pronunciation-inline" />
              )}
              {!isCorrect && isGrammarMistake && currentItem && (
                <WordGrammarTableButton
                  item={currentItem}
                  userAnswer={answer}
                  correctAnswer={correctWord}
                />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* --- Eşleştirme (tek çift) --- */
  if (mistake.exerciseType === "matching") {
    const ru = (qd.ru as string) || currentItem?.ru || "";
    const correctTranslation = (qd.translation as string) || mistake.correctAnswer;

    const handleCheck = async () => {
      if (revealed) return;
      await checkAnswer(answer, correctTranslation, mistake);
    };

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.matching)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          <div
            className="flashcard-ru"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", cursor: "pointer" }}
            onClick={() => {
              if (Boolean(showPronunciation) && isTTSSupported()) {
                speak(ru, "ru-RU");
              }
            }}
            title={t.listen}
          >
            <span>{ru}</span>
            <SpeakButton text={ru} size="sm" />
          </div>
          {currentItem && shouldShowPronunciation(revealed) && <PronunciationText item={currentItem} />}
          <p className="practice-instruction">{t.matchPairs}</p>
        </div>

        <div className="practice-input-row">
          <input
            ref={inputRef}
            type="text"
            className="practice-input"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !revealed) handleCheck(); }}
            placeholder={t.typeYourAnswer}
            disabled={revealed}
            autoFocus
          />
          {!revealed && (
            <button className="practice-btn practice-btn-primary" onClick={handleCheck}>
              {t.check}
            </button>
          )}
        </div>

        {revealed && (
          <div className="practice-feedback">
            <div>
              <span className={isCorrect ? "feedback-correct" : "feedback-wrong"}>
                {feedbackMsg}
              </span>
              {renderFeedbackMeaning(currentItem, ru, correctTranslation)}
              {currentItem && shouldShowPronunciation(revealed) && (
                <PronunciationText item={currentItem} className="pronunciation-inline" />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* --- Dinleme --- */
  if (mistake.exerciseType === "listening") {
    const correctWord = (qd.correctWord as string) || mistake.correctAnswer;

    const handlePlay = () => speak(correctWord);
    const handleCheck = async () => {
      if (revealed) return;
      await checkAnswer(answer, correctWord, mistake);
    };

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.listening)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          {ttsSupported ? (
            <div className="listen-btns">
              <button className="listen-play-btn" onClick={handlePlay}>
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} width={28} height={28}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6.5 8.5l5-4v15l-5-4H4a1 1 0 01-1-1v-5a1 1 0 011-1h2.5z" />
                </svg>
                {t.play}
              </button>
              <button className="listen-replay-btn" onClick={handlePlay}>
                {t.replay}
              </button>
            </div>
          ) : (
            <p className="practice-type-warning">{t.ttsNotSupported}</p>
          )}
          <p className="practice-instruction">{t.listenAndType}</p>
        </div>

        <div className="practice-input-row">
          <input
            ref={inputRef}
            type="text"
            className={`practice-input${
              revealed && warningKind
                ? " practice-input-warning"
                : revealed && isGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !revealed) handleCheck(); }}
            placeholder={t.typeYourAnswer}
            disabled={revealed}
            autoFocus
          />
          {!revealed && (
            <button className="practice-btn practice-btn-primary" onClick={handleCheck}>
              {t.check}
            </button>
          )}
        </div>

        {revealed && (
          <div className="practice-feedback">
            <div>
              <span
                className={
                  isCorrect
                    ? warningKind
                      ? "feedback-warning"
                      : "feedback-correct"
                    : isGrammarMistake
                      ? "feedback-not-quite"
                      : "feedback-wrong"
                }
              >
                {feedbackMsg}
              </span>
              {isCorrect && warningKind && (
                <div className="mt-1 text-sm">
                  {renderAnswerWarningDiff(answer, correctWord, warningKind)}
                </div>
              )}
              {renderFeedbackMeaning(currentItem, correctWord)}
              {currentItem && shouldShowPronunciation(revealed) && (
                <PronunciationText item={currentItem} className="pronunciation-inline" />
              )}
              {!isCorrect && isGrammarMistake && currentItem && (
                <WordGrammarTableButton
                  item={currentItem}
                  userAnswer={answer}
                  correctAnswer={correctWord}
                />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* --- Konuşma (Speaking) --- */
  if (mistake.exerciseType === "speaking") {
    const targetText = (qd.targetText as string) || currentItem?.ru || mistake.correctAnswer;
    const translation =
      (qd.translation as string) ||
      (currentItem ? (translationLang === "tr" ? currentItem.tr : currentItem.en) : "") ||
      "";

    const handleSpeakingMic = async () => {
      if (revealed) return;
      if (speakingListening) {
        speakingAbortedRef.current = true;
        stopSpeechRecognition();
        setSpeakingListening(false);
        return;
      }
      speakingAbortedRef.current = false;
      setSpeakingListening(true);
      setSpeechError(null);
      try {
        const transcript = await recognizeSpeech("ru-RU");
        if (speakingAbortedRef.current) return;
        setSpeakingListening(false);
        const match = compareRussianSpeech(transcript, targetText, currentItem?.numberValue);
        await checkAnswer(match ? targetText : transcript, targetText, mistake);
      } catch (err: unknown) {
        if (speakingAbortedRef.current) return;
        setSpeakingListening(false);
        const errMsg = err instanceof Error ? err.message : String(err);
        if (errMsg === "not-allowed" || errMsg.includes("permission")) {
          setSpeechError(t.micNotSupported);
        } else if (errMsg === "no-speech") {
          setSpeechError(uiLang === "tr" ? "Ses algılanamadı. Tekrar deneyin." : "No speech detected. Try again.");
        } else {
          setSpeechError(uiLang === "tr" ? "Konuşma tanıma hatası. Tekrar deneyin." : "Speech recognition error. Try again.");
        }
      }
    };

    const isNumber = currentItem?.numberValue !== undefined && currentItem?.numberValue !== null;
    const targetDisplay = isNumber ? `${currentItem.numberValue} (${targetText})` : targetText;

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.speaking)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>{targetDisplay}</span>
            <SpeakButton text={targetText} size="sm" />
          </div>
          {translation && <p className="practice-hint">{translation}</p>}
          {currentItem && shouldShowPronunciation(revealed) && <PronunciationText item={currentItem} />}
        </div>

        <div className="flex flex-col items-center justify-center gap-4 my-6">
          <button
            type="button"
            onClick={handleSpeakingMic}
            disabled={revealed && (isCorrect === true || isSkipped)}
            className={`px-6 py-3.5 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all cursor-pointer shadow-md ${
              speakingListening
                ? "bg-rose-600 text-white animate-pulse ring-4 ring-rose-500/30 hover:bg-rose-700"
                : revealed && isCorrect === true
                ? "bg-emerald-600 text-white cursor-default"
                : revealed && isSkipped
                ? "bg-secondary text-muted-foreground opacity-60 cursor-not-allowed"
                : "bg-accent text-white hover:opacity-95 ring-2 ring-accent/30"
            }`}
          >
            <Mic className={`w-5 h-5 ${speakingListening ? "animate-bounce" : ""}`} />
            <span>
              {speakingListening
                ? t.listeningState
                : isCorrect === false
                ? t.tryAgain
                : t.startSpeaking}
            </span>
          </button>

          <button
            type="button"
            onClick={() => speak(targetText)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 transition-colors cursor-pointer border border-border"
          >
            <Volume2 className="w-4 h-4 text-accent" />
            <span>{t.play}</span>
          </button>

          {speechError && (
            <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 rounded-xl text-center max-w-md">
              {speechError}
            </div>
          )}

          {revealed && (
            <div className="practice-feedback w-full max-w-md">
              <div>
                <span className={isCorrect ? "feedback-correct" : "feedback-wrong"}>
                  {feedbackMsg}
                </span>
                {renderFeedbackMeaning(currentItem, targetText, translation)}
                {currentItem && shouldShowPronunciation(revealed) && (
                  <PronunciationText item={currentItem} className="pronunciation-inline" />
                )}
              </div>
              <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
                {t.next}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* --- Kelime Bankası / Cümle Kurucu (Word Bank) --- */
  if (mistake.exerciseType === "wordBank") {
    const hint =
      (qd.hint as string) ||
      (currentItem ? (translationLang === "tr" ? currentItem.exampleTr : currentItem.exampleEn || currentItem.exampleTr) : "") ||
      mistake.correctAnswer;
    const targetSentence = (qd.targetSentence as string) || mistake.correctAnswer;

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.sentenceBuilder)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          <span className="practice-type-badge mb-2">{t.translateToRussian}</span>
          <div className="flashcard-ru flashcard-target text-xl sm:text-2xl font-bold my-2">
            {hint}
          </div>
          <p className="practice-instruction">{t.tapWordsInOrder}</p>
        </div>

        <WordBankDnd
          selectedTokens={wbSelectedTokens}
          bankTokens={wbBankTokens}
          onTokensChange={(selected, bank) => {
            setWbSelectedTokens(selected);
            setWbBankTokens(bank);
          }}
          onPickWord={handleWbPickWord}
          onUnpickWord={handleWbUnpickWord}
          disabled={revealed}
          emptyPlaceholder={t.tapWordsInOrder}
        />

        {!revealed && (
          <div className="flex justify-center mb-6">
            <button
              type="button"
              className="practice-btn practice-btn-primary min-w-[180px]"
              onClick={handleWbCheck}
              disabled={wbSelectedTokens.length === 0}
            >
                  {t.checkAnswer}
                </button>
              </div>
            )}

            {revealed && (
              <div className="practice-feedback">
                <div>
                  <span className={isCorrect ? "feedback-correct" : "feedback-wrong"}>
                    {feedbackMsg}
                  </span>
                  {renderFeedbackMeaning(currentItem)}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="feedback-meaning">{targetSentence}</span>
                    <SpeakButton text={targetSentence} size="sm" />
                  </div>
                </div>
                <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
                  {t.next}
                </button>
              </div>
            )}
      </div>
    );
  }

  /* --- Dikte (Dictation) --- */
  if (mistake.exerciseType === "dictation") {
    const linkedItem = currentItem || (qd.item as Item | undefined);
    const targetSentence =
      (qd.targetSentence as string) || linkedItem?.exampleRu || mistake.correctAnswer;
    const translation =
      (qd.translation as string) ||
      (linkedItem
        ? (translationLang === "tr"
            ? linkedItem.exampleTr || linkedItem.exampleEn
            : linkedItem.exampleEn || linkedItem.exampleTr) || ""
        : "");
    const wordCount =
      typeof qd.wordCount === "number" && qd.wordCount > 0
        ? qd.wordCount
        : countDictationWords(targetSentence);

    const handlePlay = () => speak(targetSentence);
    const handlePlaySlow = () => speak(targetSentence, "ru-RU", { rate: 0.7 });

    const handleDictCheck = async () => {
      if (revealed || !answer.trim()) return;
      const result = compareDictationAnswer(answer, targetSentence, linkedItem);
      setDictResult(result);
      setIsCorrect(result.isCorrect);
      setWarningKind(result.warningKind === "sign" ? "sign" : null);
      setIsGrammarMistake(result.isGrammarMistake);
      setRevealed(true);

      if (result.isCorrect) {
        setScore((s) => s + 1);
        setFeedbackMsg(
          result.warningKind === "sign"
            ? t.mistakeFixedWithSignWarning
            : t.mistakeFixed
        );
        if (mistake.id) {
          try {
            await removeMistake(mistake.id);
          } catch (err) {
            console.error("removeMistake error:", err);
          }
        }
      } else {
        setFeedbackMsg(
          result.isGrammarMistake
            ? `${t.mistakeNotQuite} — ${t.showCorrect}: ${targetSentence}`
            : t.mistakeStillWrong
        );
        try {
          await recordMistake({
            exerciseType: "dictation",
            itemId: mistake.itemId,
            questionData: {
              ...qd,
              targetSentence,
              translation,
              wordCount,
            },
            userAnswer: answer.trim(),
            correctAnswer: targetSentence,
          });
        } catch (err) {
          console.error("recordMistake error:", err);
        }
      }
    };

    return (
      <div className="page-container">
        <Link href="/practice" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.practice}
        </Link>

        {questionHeader(t.dictation)}

        <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
          {renderFlashcardUnitBadge()}
          {ttsSupported ? (
            <div className="listen-btns flex-wrap">
              <button type="button" className="listen-play-btn" onClick={handlePlay}>
                <Volume2 className="w-6 h-6 shrink-0" />
                <span>{t.play}</span>
              </button>
              <button
                type="button"
                className="listen-replay-btn inline-flex items-center gap-1.5"
                onClick={handlePlaySlow}
              >
                <Volume1 className="w-4 h-4 shrink-0" />
                <span>{t.playSlow}</span>
              </button>
            </div>
          ) : (
            <p className="practice-type-warning">{t.ttsNotSupported}</p>
          )}
          <p className="practice-instruction">
            {t.dictationWordCount.replace("{count}", String(wordCount))}
          </p>
        </div>

        <div className="flex flex-col gap-3 mb-4">
          <textarea
            ref={textareaRef}
            rows={3}
            className={`practice-input w-full min-h-[5.5rem] sm:min-h-[6rem] resize-y leading-relaxed${
              revealed && dictResult?.warningKind === "sign"
                ? " practice-input-warning"
                : revealed && dictResult?.isGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !revealed) {
                e.preventDefault();
                if (answer.trim()) handleDictCheck();
              }
            }}
            placeholder={t.typeTheSentence}
            disabled={revealed}
            autoFocus
          />
          {!revealed && (
            <div className="flex justify-end">
              <button
                type="button"
                className="practice-btn practice-btn-primary w-full sm:w-auto min-w-[140px] disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleDictCheck}
                disabled={!answer.trim()}
              >
                {t.check}
              </button>
            </div>
          )}
        </div>

        {revealed && dictResult && (
          <div className="practice-feedback items-start">
            <div className="flex-1 min-w-0 space-y-1.5">
              {/* 1. Tam Doğru */}
              {dictResult.isCorrect && !dictResult.warningKind && (
                <>
                  <div className="feedback-correct">{feedbackMsg}</div>
                  <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                    {targetSentence}
                  </div>
                </>
              )}

              {/* 2. ь/ъ Uyarılı Doğru */}
              {dictResult.isCorrect && dictResult.warningKind === "sign" && (
                <>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="feedback-correct">{t.mistakeFixed}</span>
                    <span className="feedback-warning text-xs">
                      ({t.correctWithSignWarning})
                    </span>
                  </div>
                  <div className="text-sm sm:text-base">
                    {renderSignDiff(
                      dictResult.userWords.join(" "),
                      dictResult.targetWords.join(" ")
                    )}
                  </div>
                </>
              )}

              {/* 3. Not Quite (Yanlış Gramer Biçimi) */}
              {!dictResult.isCorrect && dictResult.isGrammarMistake && (
                <>
                  <div className="feedback-not-quite">{feedbackMsg}</div>
                  <div className="space-y-0.5 text-sm">
                    {dictResult.grammarPairs.map((gp) => (
                      <div key={`${gp.index}-${gp.targetWord}`} className="text-orange-600 dark:text-orange-400 font-medium">
                        — {gp.userWord} →{" "}
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {gp.targetWord}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 4. Standart Yanlış veya Geçildi */}
              {!dictResult.isCorrect && !dictResult.isGrammarMistake && (
                <>
                  <div className="feedback-wrong">
                    {isSkipped ? `${t.skipped} (${t.mistakeStillWrong})` : t.mistakeStillWrong}
                  </div>
                  <div className="text-base leading-relaxed flex flex-wrap gap-x-1.5 gap-y-0.5">
                    {dictResult.wordResults
                      .filter((w) => w.status !== "extra")
                      .map((w, idx) => (
                        <span
                          key={`${idx}-${w.word}`}
                          className={
                            w.status === "correct"
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : w.status === "sign"
                                ? "text-amber-500 dark:text-amber-400 font-semibold"
                                : "text-rose-600 dark:text-rose-400 font-bold"
                          }
                        >
                          {w.word}
                        </span>
                      ))}
                  </div>
                  {!isSkipped && answer.trim() && (
                    <div className="text-sm text-rose-500 dark:text-rose-400">
                      {t.grammarYourAnswer}: {answer.trim()}
                    </div>
                  )}
                </>
              )}

              {translation && (
                <div className="feedback-meaning">{translation}</div>
              )}
              {linkedItem && shouldShowPronunciation(revealed) && (
                <PronunciationText item={linkedItem} className="pronunciation-inline" />
              )}

              {!dictResult.isCorrect &&
                dictResult.isGrammarMistake &&
                dictResult.grammarPairs.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {dictResult.grammarPairs.map((gp) => (
                      <WordGrammarTableButton
                        key={`m-dict-gt-${gp.index}-${gp.targetWord}`}
                        item={gp.item}
                        userAnswer={gp.userWord}
                        correctAnswer={gp.targetWord}
                        labelSuffix={
                          dictResult.grammarPairs.length > 1 ? gp.targetWord : undefined
                        }
                      />
                    ))}
                  </div>
                )}
            </div>
            <button
              type="button"
              className="practice-btn practice-btn-primary shrink-0"
              onClick={nextQuestion}
            >
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* --- Fallback: Bilinmeyen tip durumunda genel kart --- */
  const fallbackHint = (qd.hint as string) || (currentItem ? (translationLang === "tr" ? currentItem.tr : currentItem.en) : "") || mistake.correctAnswer;
  return (
    <div className="page-container">
      <Link href="/practice" className="back-link">
        <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t.practice}
      </Link>

      {questionHeader(t.myMistakes)}

      <div className="flashcard" style={currentUnit ? { paddingTop: "3.25rem" } : undefined}>
        {renderFlashcardUnitBadge()}
        <div className="flashcard-ru">
          <span>{fallbackHint}</span>
        </div>
        <p className="practice-instruction">{t.typeYourAnswer}</p>
      </div>

      <div className="practice-input-row">
        <input
          ref={inputRef}
          type="text"
          className={`practice-input${
            revealed && warningKind
              ? " practice-input-warning"
              : revealed && isGrammarMistake
                ? " practice-input-not-quite"
                : ""
          }`}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !revealed) checkAnswer(answer, mistake.correctAnswer, mistake); }}
          placeholder={t.typeYourAnswer}
          disabled={revealed}
          autoFocus
        />
        {!revealed && (
          <button className="practice-btn practice-btn-primary" onClick={() => checkAnswer(answer, mistake.correctAnswer, mistake)}>
            {t.check}
          </button>
        )}
      </div>

      {revealed && (
        <div className="practice-feedback">
          <div>
            <span
              className={
                isCorrect
                  ? warningKind
                    ? "feedback-warning"
                    : "feedback-correct"
                  : isGrammarMistake
                    ? "feedback-not-quite"
                    : "feedback-wrong"
              }
            >
              {feedbackMsg}
            </span>
            {isCorrect && warningKind && (
              <div className="mt-1 text-sm">
                {renderAnswerWarningDiff(answer, mistake.correctAnswer, warningKind)}
              </div>
            )}
            {renderFeedbackMeaning(currentItem)}
            {currentItem && shouldShowPronunciation(revealed) && (
              <PronunciationText item={currentItem} className="pronunciation-inline" />
            )}
            {!isCorrect && isGrammarMistake && currentItem && (
              <WordGrammarTableButton
                item={currentItem}
                userAnswer={answer}
                correctAnswer={mistake.correctAnswer}
              />
            )}
          </div>
          <button className="practice-btn practice-btn-primary" onClick={nextQuestion}>
            {t.next}
          </button>
        </div>
      )}
    </div>
  );
}
