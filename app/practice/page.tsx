/**
 * Alıştırma sayfası — /practice
 * Faz 7.5: Çoklu Ünite Seçimi (Multi-select) ve Karışık Mod (Mixed Mode).
 * 
 * 1. Ünite Seçimi:
 *    - Çoklu seçim desteği (checkbox listesi).
 *    - "Tüm Üniteler" seçildiğinde tüm tamamlanmış üniteler seçilir ve kilitlenir.
 *    - Kullanıcı "Tüm Üniteler"i kaldırıp belirli üniteleri seçebilir.
 *    - Sadece dersi tamamlanmış üniteler listelenir (Faz 6.6 kuralı).
 * 
 * 2. Karışık Mod (Mixed Mode):
 *    - 4 soru tipini (Çoktan seçmeli, Boşluk doldurma, Eşleştirme, Dinleme) rastgele harmanlayan 10 soruluk alıştırma.
 *    - İstenirse tekil modlar da seçilebilir.
 */

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { db } from "@/lib/db";
import { getProgress, isUnitUnlocked } from "@/lib/progress";
import {
  Lock,
  Unlock,
  RotateCcw,
  Mic,
  Volume1,
  Volume2,
  Blocks,
  SlidersHorizontal,
  Shuffle,
  Type,
  PenLine,
  Link2,
  Headphones,
  Trophy,
  CheckCircle2,
  BookOpen,
  Zap,
  SkipForward,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { getAllUnits, getUnitById, getUnitTitle } from "@/lib/content";
import {
  generateMultipleChoice,
  generateFillBlank,
  generateMatching,
  MATCHING_MAX_PAIRS,
  generateListening,
  generateSpeaking,
  generateWordBank,
  generateDictation,
  generateMixedPractice,
  compareRussianAnswer,
  compareDictationAnswer,
  countDictationWords,
} from "@/lib/exercises";
import type {
  MultipleChoiceQuestion,
  FillBlankQuestion,
  MatchingQuestion,
  ListeningQuestion,
  SpeakingQuestion,
  WordBankQuestion,
  DictationQuestion,
  DictationCheckResult,
  MixedQuestion,
  AnswerWarningKind,
} from "@/lib/exercises";
import { speak, isTTSSupported, initVoices } from "@/lib/tts";
import {
  isSpeechRecognitionSupported,
  recognizeSpeech,
  stopSpeechRecognition,
  compareRussianSpeech,
} from "@/lib/speech";
import { recordMistake, removeMistakeByKey, getMistakeCount } from "@/lib/mistakes";
import { PronunciationText } from "@/components/pronunciation-text";
import { shouldShowPronunciation, renderHighlightedText, renderSentenceWithBlank, renderMcHint, renderAnswerWarningDiff, renderSignDiff } from "@/lib/exercises-ui";
import { SpeakButton } from "@/components/SpeakButton";
import { WordBankDnd } from "@/components/WordBankDnd";
import { WordGrammarTableButton } from "@/components/WordGrammarTableButton";
import type { Item, ExerciseType, WordToken } from "@/types";

/** Alıştırma modu: 4 tekil tür veya Karışık Mod */
export type PracticeMode = "mixed" | ExerciseType;

/** Alıştırma durumları */
type Phase = "select" | "active" | "result";


/** Fisher-Yates ile kopya karıştırma (eşleştirme sağ sütunu için) */
function shuffledPairs<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Practice geçici "Tüm Üniteleri Aç" localStorage anahtarları */
const PRACTICE_UNLOCK_ALL_KEY = "practiceUnlockAllUnits";
const PRACTICE_UNLOCK_PREV_KEY = "practiceUnlockPrevSelection";

/** Item'ın çeviri dilindeki anlamını döndürür */
function getMeaning(item: Item, translationLang: string): string {
  const tr = translationLang === "tr" ? item.tr : item.en;
  return tr || item.tr || item.en || "";
}

export default function PracticePage() {
  const { uiLang, translationLang, showPronunciation } = useLang();
  const t = getMessages(uiLang);
  const units = getAllUnits();

  // Çoklu ünite seçimi durumu
  const [realCompletedUnitIds, setRealCompletedUnitIds] = useState<Set<string>>(new Set());
  const [completedUnitIds, setCompletedUnitIds] = useState<Set<string>>(new Set());
  const [allUnlockedInPractice, setAllUnlockedInPractice] = useState(false);
  const [isAllUnits, setIsAllUnits] = useState(true);
  const [selectedUnits, setSelectedUnits] = useState<string[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [items, setItems] = useState<Item[]>([]);
  const [exerciseType, setExerciseType] = useState<PracticeMode>("mixed");
  const [phase, setPhase] = useState<Phase>("select");
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(true);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [ttsSupported, setTtsSupported] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [questionCount, setQuestionCount] = useState<number>(10);

  // Karışık mod tür seçimi state (Faz 11.7)
  const [selectedMixedModes, setSelectedMixedModes] = useState<ExerciseType[]>([
    "multipleChoice",
    "fillBlank",
    "matching",
    "listening",
    "speaking",
    "wordBank",
  ]);
  const [isMixedModesDialogOpen, setIsMixedModesDialogOpen] = useState(false);

  const toggleMixedMode = (mode: ExerciseType) => {
    setSelectedMixedModes((prev) => {
      if (prev.includes(mode)) {
        return prev.filter((m) => m !== mode);
      } else {
        return [...prev, mode];
      }
    });
  };

  // Karışık mod (Mixed) state
  const [mixedQuestions, setMixedQuestions] = useState<MixedQuestion[]>([]);
  const [mixedIndex, setMixedIndex] = useState(0);
  const [mixedRevealed, setMixedRevealed] = useState(false);
  const [mixedIsCorrect, setMixedIsCorrect] = useState<boolean | null>(null);
  const [mixedWarningKind, setMixedWarningKind] = useState<AnswerWarningKind | null>(null);
  const [mixedGrammarMistake, setMixedGrammarMistake] = useState(false);
  const [mixedAnswer, setMixedAnswer] = useState("");
  const [mixedMcSelected, setMixedMcSelected] = useState<number | null>(null);
  const [mixedMatchLeft, setMixedMatchLeft] = useState<string | null>(null);
  const [mixedMatchRight, setMixedMatchRight] = useState<string | null>(null);
  const [mixedMatchedIds, setMixedMatchedIds] = useState<Set<string>>(new Set());
  const [mixedMatchWrong, setMixedMatchWrong] = useState(false);
  const [mixedMatchHadError, setMixedMatchHadError] = useState(false);
  const [mixedMatchRightOrder, setMixedMatchRightOrder] = useState<{ id: string; translation: string }[]>([]);
  const [mixedSpeakingListening, setMixedSpeakingListening] = useState(false);
  const [mixedSpeakingTranscript, setMixedSpeakingTranscript] = useState("");
  const [mixedSpeakingError, setMixedSpeakingError] = useState<string | null>(null);
  const [mixedWbBankTokens, setMixedWbBankTokens] = useState<WordToken[]>([]);
  const [mixedWbSelectedTokens, setMixedWbSelectedTokens] = useState<WordToken[]>([]);

  // Çoktan seçmeli state (Tekil mod)
  const [mcQuestions, setMcQuestions] = useState<MultipleChoiceQuestion[]>([]);
  const [mcIndex, setMcIndex] = useState(0);
  const [mcSelected, setMcSelected] = useState<number | null>(null);
  const [mcRevealed, setMcRevealed] = useState(false);

  // Boşluk doldurma state (Tekil mod)
  const [fbQuestions, setFbQuestions] = useState<FillBlankQuestion[]>([]);
  const [fbIndex, setFbIndex] = useState(0);
  const [fbAnswer, setFbAnswer] = useState("");
  const [fbRevealed, setFbRevealed] = useState(false);
  const [fbCorrect, setFbCorrect] = useState<boolean | null>(null);
  const [fbWarningKind, setFbWarningKind] = useState<AnswerWarningKind | null>(null);
  const [fbGrammarMistake, setFbGrammarMistake] = useState(false);

  // Eşleştirme state (Tekil mod)
  const [matchData, setMatchData] = useState<MatchingQuestion | null>(null);
  const [matchSelectedLeft, setMatchSelectedLeft] = useState<string | null>(null);
  const [matchSelectedRight, setMatchSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [matchWrong, setMatchWrong] = useState(false);
  const [matchShuffledRight, setMatchShuffledRight] = useState<{ id: string; translation: string }[]>([]);
  const [matchAttempts, setMatchAttempts] = useState(0);
  const [matchCorrectCount, setMatchCorrectCount] = useState(0);
  const [matchRevealed, setMatchRevealed] = useState(false);
  const [isSkipped, setIsSkipped] = useState(false);

  // Dinleme state (Tekil mod)
  const [listenQuestions, setListenQuestions] = useState<ListeningQuestion[]>([]);
  const [listenIndex, setListenIndex] = useState(0);
  const [listenAnswer, setListenAnswer] = useState("");
  const [listenRevealed, setListenRevealed] = useState(false);
  const [listenCorrect, setListenCorrect] = useState<boolean | null>(null);
  const [listenWarningKind, setListenWarningKind] = useState<AnswerWarningKind | null>(null);
  const [listenGrammarMistake, setListenGrammarMistake] = useState(false);

  // Konuşma state (Tekil mod)
  const [speakingQuestions, setSpeakingQuestions] = useState<SpeakingQuestion[]>([]);
  const [speakingIndex, setSpeakingIndex] = useState(0);
  const [speakingRevealed, setSpeakingRevealed] = useState(false);
  const [speakingCorrect, setSpeakingCorrect] = useState<boolean | null>(null);
  const [speakingListening, setSpeakingListening] = useState(false);
  const [speakingTranscript, setSpeakingTranscript] = useState("");
  const [speakingError, setSpeakingError] = useState<string | null>(null);

  // Kelime Bankası (Cümle Kurucu) state (Tekil mod)
  const [wbQuestions, setWbQuestions] = useState<WordBankQuestion[]>([]);
  const [wbIndex, setWbIndex] = useState(0);
  const [wbBankTokens, setWbBankTokens] = useState<WordToken[]>([]);
  const [wbSelectedTokens, setWbSelectedTokens] = useState<WordToken[]>([]);
  const [wbRevealed, setWbRevealed] = useState(false);
  const [wbIsCorrect, setWbIsCorrect] = useState<boolean | null>(null);

  // Dikte (Dictation) state (Tekil mod — Karışık Mod'a dahil değildir)
  const [dictQuestions, setDictQuestions] = useState<DictationQuestion[]>([]);
  const [dictIndex, setDictIndex] = useState(0);
  const [dictAnswer, setDictAnswer] = useState("");
  const [dictRevealed, setDictRevealed] = useState(false);
  const [dictResult, setDictResult] = useState<DictationCheckResult | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const dictTextareaRef = useRef<HTMLTextAreaElement>(null);
  const matchWrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchFinishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mixedMatchWrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakingAbortedRef = useRef(false);
  /** Arka arkaya oturumlarda aynı soruların tekrar gelmesini önleyen son sorulan öğe ID'leri */
  const recentItemIdsRef = useRef<Set<string>>(new Set());

  const clearMatchTimers = useCallback(() => {
    if (matchWrongTimerRef.current !== null) {
      clearTimeout(matchWrongTimerRef.current);
      matchWrongTimerRef.current = null;
    }
    if (matchFinishTimerRef.current !== null) {
      clearTimeout(matchFinishTimerRef.current);
      matchFinishTimerRef.current = null;
    }
    if (mixedMatchWrongTimerRef.current !== null) {
      clearTimeout(mixedMatchWrongTimerRef.current);
      mixedMatchWrongTimerRef.current = null;
    }
  }, []);

  /** Alıştırma yapılabilen tüm üniteler (Alfabe hariç) */
  const exerciseUnits = units.filter((u) => u.hasExercises);
  /** Practice'te şu an seçilebilir olan üniteler */
  const completedUnits = units.filter((u) => completedUnitIds.has(u.id));
  /** Gerçek ilerlemede hâlâ kilitli olan en az bir alıştırma ünitesi var mı? */
  const hasLockedExerciseUnits = exerciseUnits.some((u) => !realCompletedUnitIds.has(u.id));

  // Dropdown dışına tıklandığında kapat
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownOpen]);

  /** Karışık mod sorusunu hazırla */
  const prepareMixedQuestion = useCallback((q: MixedQuestion) => {
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    clearMatchTimers();
    setIsSkipped(false);
    setMixedRevealed(false);
    setMixedIsCorrect(null);
    setMixedWarningKind(null);
    setMixedGrammarMistake(false);
    setMixedAnswer("");
    setMixedMcSelected(null);
    setMixedMatchLeft(null);
    setMixedMatchRight(null);
    setMixedMatchedIds(new Set());
    setMixedMatchWrong(false);
    setMixedMatchHadError(false);
    setMixedSpeakingListening(false);
    setMixedSpeakingTranscript("");
    setMixedSpeakingError(null);

    if (q.kind === "matching") {
      setMixedMatchRightOrder(shuffledPairs(q.data.pairs.map((p) => ({ id: p.id, translation: p.translation }))));
    }
    if (q.kind === "listening" && isTTSSupported()) {
      speak(q.data.correctWord);
    }
    if (q.kind === "wordBank") {
      setMixedWbBankTokens(
        q.data.shuffledWords.map((w, idx) => ({ id: `m-wb-${idx}-${w}`, word: w }))
      );
      setMixedWbSelectedTokens([]);
    }
  }, [clearMatchTimers]);

  /** Seçilen filtrelere göre kelimeleri yükler */
  const loadFilteredItems = useCallback(
    async (all: boolean, selected: string[], compIds: Set<string>): Promise<Item[]> => {
      let allWordItems = await db.items.where("type").equals("word").toArray();
      if (allWordItems.length === 0) {
        allWordItems = getAllUnits().flatMap((u) => {
          const unitData = getUnitById(u.id);
          return (unitData?.items || [])
            .filter((i) => i.type === "word")
            .map((raw) => ({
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
            }));
        });
      }

      const activeUnitSet = all ? compIds : new Set(selected);
      return allWordItems.filter((item) => activeUnitSet.has(item.unitId));
    },
    []
  );

  /** Alıştırma oturumunu başlatır */
  const initExerciseWith = useCallback(
    (pool: Item[], type: PracticeMode, qCount: number) => {
      setScore(0);
      setIsSkipped(false);
      setMatchRevealed(false);
      setPhase("active");
      speakingAbortedRef.current = true;
      stopSpeechRecognition();
      clearMatchTimers();

      // Daha önce sorulmamış öğelere öncelik ver (tüm havuz tüketildiğinde sıfırla)
      const neededEstimate =
        type === "mixed"
          ? qCount + 8
          : type === "matching"
          ? Math.min(qCount, MATCHING_MAX_PAIRS)
          : qCount;
      const freshItems = pool.filter((item) => !recentItemIdsRef.current.has(item.id));
      let sessionPool: Item[];
      if (freshItems.length >= neededEstimate) {
        sessionPool = freshItems;
      } else {
        // Kalan görülmemiş öğeleri koru, geçmişi sıfırlayıp diğer öğelerle tamamla
        recentItemIdsRef.current.clear();
        const freshIds = new Set(freshItems.map((i) => i.id));
        const rest = pool.filter((i) => !freshIds.has(i.id));
        sessionPool = [...freshItems, ...rest];
      }

      const markUsed = (ids: string[]) => {
        ids.forEach((id) => recentItemIdsRef.current.add(id));
      };

      switch (type) {
        case "mixed": {
          const qs = generateMixedPractice(
            sessionPool,
            translationLang,
            qCount,
            ttsSupported,
            speechSupported,
            selectedMixedModes,
            pool
          );
          const usedIds: string[] = [];
          qs.forEach((q) => {
            if (q.kind === "matching") {
              q.data.pairs.forEach((p) => usedIds.push(p.id));
            } else {
              usedIds.push(q.data.item.id);
            }
          });
          markUsed(usedIds);
          setMixedQuestions(qs);
          setMixedIndex(0);
          if (qs.length > 0) prepareMixedQuestion(qs[0]);
          break;
        }
        case "multipleChoice": {
          const q = generateMultipleChoice(sessionPool, translationLang, qCount, pool);
          markUsed(q.map((x) => x.item.id));
          setMcQuestions(q);
          setMcIndex(0);
          setMcSelected(null);
          setMcRevealed(false);
          break;
        }
        case "fillBlank": {
          const q = generateFillBlank(sessionPool, translationLang, qCount);
          markUsed(q.map((x) => x.item.id));
          setFbQuestions(q);
          setFbIndex(0);
          setFbAnswer("");
          setFbRevealed(false);
          setFbCorrect(null);
          setFbWarningKind(null);
          setFbGrammarMistake(false);
          break;
        }
        case "matching": {
          // Tekil eşleştirmede ekranı kalabalıklaştırmamak için soru sayısından bağımsız olarak en fazla 4 çift
          const q = generateMatching(sessionPool, translationLang, Math.min(qCount, MATCHING_MAX_PAIRS));
          markUsed(q.pairs.map((p) => p.id));
          setMatchData(q);
          setMatchSelectedLeft(null);
          setMatchSelectedRight(null);
          setMatchedIds(new Set());
          setMatchWrong(false);
          setMatchAttempts(0);
          setMatchCorrectCount(0);
          const shuffled = shuffledPairs(q.pairs.map((p) => ({ id: p.id, translation: p.translation })));
          setMatchShuffledRight(shuffled);
          break;
        }
        case "listening": {
          const q = generateListening(sessionPool, qCount);
          markUsed(q.map((x) => x.item.id));
          setListenQuestions(q);
          setListenIndex(0);
          setListenAnswer("");
          setListenRevealed(false);
          setListenCorrect(null);
          setListenWarningKind(null);
          setListenGrammarMistake(false);
          if (q.length > 0 && isTTSSupported()) {
            speak(q[0].correctWord);
          }
          break;
        }
        case "speaking": {
          const q = generateSpeaking(sessionPool, translationLang, qCount);
          markUsed(q.map((x) => x.item.id));
          setSpeakingQuestions(q);
          setSpeakingIndex(0);
          setSpeakingRevealed(false);
          setSpeakingCorrect(null);
          setSpeakingListening(false);
          setSpeakingTranscript("");
          setSpeakingError(null);
          break;
        }
        case "wordBank": {
          const q = generateWordBank(sessionPool, translationLang, qCount, pool);
          markUsed(q.map((x) => x.item.id));
          setWbQuestions(q);
          setWbIndex(0);
          setWbRevealed(false);
          setWbIsCorrect(null);
          if (q.length > 0) {
            setWbBankTokens(
              q[0].shuffledWords.map((w, idx) => ({ id: `wb-0-${idx}-${w}`, word: w }))
            );
            setWbSelectedTokens([]);
          } else {
            setWbBankTokens([]);
            setWbSelectedTokens([]);
          }
          break;
        }
        case "dictation": {
          const q = generateDictation(sessionPool, translationLang, qCount);
          markUsed(q.map((x) => x.item.id));
          setDictQuestions(q);
          setDictIndex(0);
          setDictAnswer("");
          setDictRevealed(false);
          setDictResult(null);
          if (q.length > 0 && isTTSSupported()) {
            speak(q[0].targetSentence);
          }
          break;
        }
      }
    },
    [translationLang, ttsSupported, speechSupported, prepareMixedQuestion, selectedMixedModes, clearMatchTimers]
  );

  /** İlk veri yükleme */
  useEffect(() => {
    async function load() {
      const allProg = await db.progress.toArray();
      // Ünitenin practice'de seçilebilir olması için:
      // 1) isUnitUnlocked ile doğrusal olarak açık olmalı
      // 2) hasExercises true olmalı
      // 3) lessonDone true olmalı
      const availableIds = new Set(
        units
          .filter((u) => {
            const isUnlocked = isUnitUnlocked(u.id, units, allProg);
            const prog = allProg.find((p) => p.unitId === u.id);
            return isUnlocked && u.hasExercises && Boolean(prog?.lessonDone);
          })
          .map((u) => u.id)
      );
      setRealCompletedUnitIds(availableIds);

      // Daha önce Practice içinde "Tüm Üniteleri Aç" etkinleştirildiyse koru
      let savedUnlockAll = false;
      try {
        savedUnlockAll = localStorage.getItem(PRACTICE_UNLOCK_ALL_KEY) === "true";
      } catch {
        savedUnlockAll = false;
      }

      const effectiveIds = savedUnlockAll
        ? new Set(units.filter((u) => u.hasExercises).map((u) => u.id))
        : availableIds;

      setAllUnlockedInPractice(savedUnlockAll);
      setCompletedUnitIds(effectiveIds);

      // Başlangıçta tüm açık üniteleri seç
      const validCompletedIds = units
        .filter((u) => effectiveIds.has(u.id))
        .map((u) => u.id);
      setSelectedUnits(validCompletedIds);

      const loaded = await loadFilteredItems(true, validCompletedIds, effectiveIds);
      setItems(loaded);
      setTtsSupported(isTTSSupported());
      initVoices();
      setSpeechSupported(isSpeechRecognitionSupported());
      const mc = await getMistakeCount();
      setMistakeCount(mc);
      setLoading(false);
    }
    load();
    return () => {
      speakingAbortedRef.current = true;
      stopSpeechRecognition();
      clearMatchTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** "Tüm Üniteler" seçeneğini değiştir (sadece dersi tamamlanmış üniteleri seçer) */
  const handleToggleAllUnits = async (checked: boolean) => {
    recentItemIdsRef.current.clear();
    setIsAllUnits(checked);
    const completedIds = completedUnits.map((u) => u.id);
    const nextSelected = checked ? completedIds : [];
    setSelectedUnits(nextSelected);

    const loaded = await loadFilteredItems(checked, nextSelected, completedUnitIds);
    setItems(loaded);
  };

  /** Tekil ünite seçimini değiştir (kilitli üniteler seçilemez) */
  const handleToggleUnit = async (unitId: string) => {
    if (!completedUnitIds.has(unitId)) return; // Kilitli ünite seçilemez
    if (isAllUnits) return; // Tüm üniteler aktifken kilitli
    recentItemIdsRef.current.clear();
    let next: string[];
    if (selectedUnits.includes(unitId)) {
      next = selectedUnits.filter((id) => id !== unitId);
    } else {
      next = [...selectedUnits, unitId];
    }

    const completedIds = completedUnits.map((u) => u.id);

    // Eğer tamamlanmış tüm üniteler tek tek seçildiyse "Tüm Üniteler"e dön
    const allCompletedSelected =
      completedIds.length > 0 &&
      completedIds.every((id) => next.includes(id));

    if (allCompletedSelected) {
      setIsAllUnits(true);
      setSelectedUnits(completedIds);
      const loaded = await loadFilteredItems(true, completedIds, completedUnitIds);
      setItems(loaded);
    } else {
      setSelectedUnits(next);
      const loaded = await loadFilteredItems(false, next, completedUnitIds);
      setItems(loaded);
    }
  };

  /** Practice içinde test amaçlı tüm alıştırma ünitelerini geçici olarak aç */
  const handleUnlockAllUnits = async () => {
    recentItemIdsRef.current.clear();
    try {
      localStorage.setItem(
        PRACTICE_UNLOCK_PREV_KEY,
        JSON.stringify({ isAllUnits, selectedUnits })
      );
      localStorage.setItem(PRACTICE_UNLOCK_ALL_KEY, "true");
    } catch {
      // ignore storage errors
    }

    const allExerciseIds = units.filter((u) => u.hasExercises).map((u) => u.id);
    const allSet = new Set(allExerciseIds);
    setAllUnlockedInPractice(true);
    setCompletedUnitIds(allSet);
    setIsAllUnits(true);
    setSelectedUnits(allExerciseIds);

    const loaded = await loadFilteredItems(true, allExerciseIds, allSet);
    setItems(loaded);
  };

  /** Geçici açılan tüm üniteleri geri al ve kullanıcının gerçek ilerlemesine dön */
  const handleRevertUnlockedUnits = async () => {
    recentItemIdsRef.current.clear();
    let prevIsAll = true;
    let prevSelected: string[] | null = null;
    try {
      const rawPrev = localStorage.getItem(PRACTICE_UNLOCK_PREV_KEY);
      if (rawPrev) {
        const parsed = JSON.parse(rawPrev) as {
          isAllUnits?: boolean;
          selectedUnits?: string[];
        };
        if (typeof parsed.isAllUnits === "boolean") prevIsAll = parsed.isAllUnits;
        if (Array.isArray(parsed.selectedUnits)) prevSelected = parsed.selectedUnits;
      }
      localStorage.removeItem(PRACTICE_UNLOCK_ALL_KEY);
      localStorage.removeItem(PRACTICE_UNLOCK_PREV_KEY);
    } catch {
      // ignore storage errors
    }

    const realIdsList = units
      .filter((u) => realCompletedUnitIds.has(u.id))
      .map((u) => u.id);

    const restoredSelected =
      !prevIsAll && prevSelected
        ? prevSelected.filter((id) => realCompletedUnitIds.has(id))
        : realIdsList;
    const restoredIsAll =
      prevIsAll ||
      (realIdsList.length > 0 &&
        realIdsList.every((id) => restoredSelected.includes(id)));

    setAllUnlockedInPractice(false);
    setCompletedUnitIds(new Set(realCompletedUnitIds));
    setIsAllUnits(restoredIsAll);
    setSelectedUnits(restoredIsAll ? realIdsList : restoredSelected);

    const loaded = await loadFilteredItems(
      restoredIsAll,
      restoredIsAll ? realIdsList : restoredSelected,
      realCompletedUnitIds
    );
    setItems(loaded);
    if (loaded.length === 0 && phase !== "select") {
      setPhase("select");
    }
  };

  /** Butonla başlat */
  const startExercise = useCallback(() => {
    if (items.length === 0) return;
    if (exerciseType === "mixed" && selectedMixedModes.length < 2) return;
    if (exerciseType === "dictation") {
      if (!ttsSupported) return;
      const hasDict = items.some((i) => {
        if (!i.exampleRu || !i.exampleRu.trim()) return false;
        const rawCount = i.exampleRu.trim().split(/\s+/).filter(Boolean).length;
        return rawCount >= 3 && countDictationWords(i.exampleRu) >= 3;
      });
      if (!hasDict) return;
    }
    initExerciseWith(items, exerciseType, questionCount);
  }, [items, exerciseType, questionCount, selectedMixedModes, ttsSupported, initExerciseWith]);

  /* ========================================
     KARIŞIK MOD (MIXED) HANDLERLARI
     ======================================== */
  const settleMixed = async (
    correct: boolean,
    type: ExerciseType,
    itemId: string,
    questionData: Record<string, unknown>,
    userAnswer: string,
    correctAnswer: string,
    warningKind: AnswerWarningKind | null = null,
    grammarMistake: boolean = false
  ) => {
    setMixedIsCorrect(correct);
    setMixedWarningKind(warningKind);
    setMixedGrammarMistake(grammarMistake);
    setMixedRevealed(true);
    if (correct) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey(type, itemId);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({ exerciseType: type, itemId, questionData, userAnswer, correctAnswer });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleMixedNext = () => {
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    clearMatchTimers();
    setIsSkipped(false);
    if (mixedIndex + 1 >= mixedQuestions.length) {
      setPhase("result");
    } else {
      const nextIdx = mixedIndex + 1;
      setMixedIndex(nextIdx);
      prepareMixedQuestion(mixedQuestions[nextIdx]);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleMixedWbPickWord = (token: WordToken) => {
    if (mixedRevealed) return;
    setMixedWbBankTokens((prev) => prev.filter((t) => t.id !== token.id));
    setMixedWbSelectedTokens((prev) => [...prev, token]);
  };

  const handleMixedWbUnpickWord = (token: WordToken) => {
    if (mixedRevealed) return;
    setMixedWbSelectedTokens((prev) => prev.filter((t) => t.id !== token.id));
    setMixedWbBankTokens((prev) => [...prev, token]);
  };

  const handleMixedWbCheck = async () => {
    if (mixedRevealed) return;
    const currentQ = mixedQuestions[mixedIndex];
    if (currentQ?.kind !== "wordBank") return;
    const wb = currentQ.data;

    const selectedWords = mixedWbSelectedTokens.map((t) => t.word);
    const isCorrect =
      selectedWords.length === wb.targetWords.length &&
      selectedWords.every((w, i) => w === wb.targetWords[i]);

    await settleMixed(
      isCorrect,
      "wordBank",
      wb.item.id,
      {
        targetSentence: wb.targetSentence,
        hint: wb.hint,
        targetWords: wb.targetWords,
        shuffledWords: wb.shuffledWords,
      },
      selectedWords.join(" "),
      wb.targetSentence
    );
  };

  /* ========================================
     TEKİL ÇOKTAN SEÇMELİ HANDLERLARI
     ======================================== */
  const handleMcSelect = async (idx: number) => {
    if (mcRevealed) return;
    const q = mcQuestions[mcIndex];
    setMcSelected(idx);
    setMcRevealed(true);
    if (idx === q.correctIndex) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey("multipleChoice", q.item.id);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({
          exerciseType: "multipleChoice",
          itemId: q.item.id,
          questionData: {
            question: q.question,
            options: q.options,
            correctIndex: q.correctIndex,
            direction: q.direction,
            item: q.item,
            variant: q.variant,
            hint: q.hint,
          },
          userAnswer: q.options[idx],
          correctAnswer: q.options[q.correctIndex],
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleMcNext = () => {
    setIsSkipped(false);
    if (mcIndex + 1 >= mcQuestions.length) {
      setPhase("result");
    } else {
      setMcIndex((i) => i + 1);
      setMcSelected(null);
      setMcRevealed(false);
    }
  };

  const handleMcSkip = async () => {
    if (mcRevealed) return;
    const q = mcQuestions[mcIndex];
    if (!q) return;
    setIsSkipped(true);
    setMcSelected(null);
    setMcRevealed(true);
    try {
      await recordMistake({
        exerciseType: "multipleChoice",
        itemId: q.item.id,
        questionData: {
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          direction: q.direction,
          item: q.item,
          variant: q.variant,
          hint: q.hint,
        },
        userAnswer: "",
        correctAnswer: q.options[q.correctIndex],
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     TEKİL BOŞLUK DOLDURMA HANDLERLARI
     ======================================== */
  const handleFbCheck = async () => {
    if (fbRevealed) return;
    const q = fbQuestions[fbIndex];
    const { isCorrect, warningKind, isGrammarMistake } = compareRussianAnswer(
      fbAnswer,
      q.correctWord,
      q.acceptedBaseWord,
      q.item
    );
    setFbCorrect(isCorrect);
    setFbWarningKind(warningKind);
    setFbGrammarMistake(isGrammarMistake);
    setFbRevealed(true);
    if (isCorrect) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey("fillBlank", q.item.id);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({
          exerciseType: "fillBlank",
          itemId: q.item.id,
          questionData: {
            sentenceWithBlank: q.sentenceWithBlank,
            correctWord: q.correctWord,
            acceptedBaseWord: q.acceptedBaseWord,
            hint: q.hint,
            fullTranslation: q.fullTranslation,
            item: q.item,
          },
          userAnswer: fbAnswer.trim(),
          correctAnswer: q.correctWord,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleFbNext = () => {
    setIsSkipped(false);
    if (fbIndex + 1 >= fbQuestions.length) {
      setPhase("result");
    } else {
      setFbIndex((i) => i + 1);
      setFbAnswer("");
      setFbRevealed(false);
      setFbCorrect(null);
      setFbWarningKind(null);
      setFbGrammarMistake(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleFbSkip = async () => {
    if (fbRevealed) return;
    const q = fbQuestions[fbIndex];
    if (!q) return;
    setIsSkipped(true);
    setFbAnswer("");
    setFbCorrect(false);
    setFbWarningKind(null);
    setFbGrammarMistake(false);
    setFbRevealed(true);
    try {
      await recordMistake({
        exerciseType: "fillBlank",
        itemId: q.item.id,
        questionData: {
          sentenceWithBlank: q.sentenceWithBlank,
          correctWord: q.correctWord,
          acceptedBaseWord: q.acceptedBaseWord,
          hint: q.hint,
          fullTranslation: q.fullTranslation,
          item: q.item,
        },
        userAnswer: "",
        correctAnswer: q.correctWord,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     TEKİL EŞLEŞTİRME HANDLERLARI
     ======================================== */
  const handleMatchLeft = (id: string) => {
    if (matchedIds.has(id) || matchRevealed) return;
    setMatchSelectedLeft(id);
    setMatchWrong(false);

    if (Boolean(showPronunciation) && isTTSSupported()) {
      const pair = matchData?.pairs.find((p) => p.id === id);
      if (pair?.ru) {
        speak(pair.ru, "ru-RU");
      }
    }

    if (matchSelectedRight !== null) {
      checkMatch(id, matchSelectedRight);
    }
  };

  const handleMatchRight = (id: string) => {
    if (matchedIds.has(id) || matchRevealed) return;
    setMatchSelectedRight(id);
    setMatchWrong(false);
    if (matchSelectedLeft !== null) {
      checkMatch(matchSelectedLeft, id);
    }
  };

  const checkMatch = async (leftId: string, rightId: string) => {
    setMatchAttempts((a) => a + 1);
    if (leftId === rightId) {
      const newMatched = new Set(matchedIds);
      newMatched.add(leftId);
      setMatchedIds(newMatched);
      setMatchCorrectCount((c) => c + 1);
      setMatchSelectedLeft(null);
      setMatchSelectedRight(null);
      await removeMistakeByKey("matching", leftId);

      if (matchData && newMatched.size >= matchData.pairs.length) {
        if (matchFinishTimerRef.current !== null) clearTimeout(matchFinishTimerRef.current);
        matchFinishTimerRef.current = setTimeout(() => {
          matchFinishTimerRef.current = null;
          setScore(matchData!.pairs.length);
          setPhase("result");
        }, 400);
      }
    } else {
      setMatchWrong(true);
      const leftPair = matchData?.pairs.find((p) => p.id === leftId);
      const rightPair = matchData?.pairs.find((p) => p.id === rightId);
      if (leftPair) {
        try {
          await recordMistake({
            exerciseType: "matching",
            itemId: leftPair.id,
            questionData: { ru: leftPair.ru, translation: leftPair.translation },
            userAnswer: rightPair?.translation || "",
            correctAnswer: leftPair.translation,
          });
        } catch (err) {
          console.error("recordMistake error:", err);
        }
        getMistakeCount().then(setMistakeCount).catch(() => { });
      }
      if (matchWrongTimerRef.current !== null) clearTimeout(matchWrongTimerRef.current);
      matchWrongTimerRef.current = setTimeout(() => {
        matchWrongTimerRef.current = null;
        setMatchSelectedLeft(null);
        setMatchSelectedRight(null);
        setMatchWrong(false);
      }, 600);
    }
  };

  const handleMatchSkip = async () => {
    if (!matchData || matchRevealed) return;
    clearMatchTimers();
    setMatchSelectedLeft(null);
    setMatchSelectedRight(null);
    setMatchWrong(false);
    setIsSkipped(true);
    setMatchRevealed(true);

    const unmatched = matchData.pairs.filter((p) => !matchedIds.has(p.id));
    for (const pair of unmatched) {
      try {
        await recordMistake({
          exerciseType: "matching",
          itemId: pair.id,
          questionData: { ru: pair.ru, translation: pair.translation },
          userAnswer: "",
          correctAnswer: pair.translation,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     TEKİL DİNLEME HANDLERLARI
     ======================================== */
  const handleListenPlay = () => {
    const q = listenQuestions[listenIndex];
    speak(q.correctWord);
  };

  const handleListenCheck = async () => {
    if (listenRevealed) return;
    const q = listenQuestions[listenIndex];
    const { isCorrect, warningKind, isGrammarMistake } = compareRussianAnswer(
      listenAnswer,
      q.correctWord,
      undefined,
      q.item
    );
    setListenCorrect(isCorrect);
    setListenWarningKind(warningKind);
    setListenGrammarMistake(isGrammarMistake);
    setListenRevealed(true);
    if (isCorrect) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey("listening", q.item.id);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({
          exerciseType: "listening",
          itemId: q.item.id,
          questionData: { correctWord: q.correctWord, item: q.item },
          userAnswer: listenAnswer.trim(),
          correctAnswer: q.correctWord,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleListenNext = () => {
    setIsSkipped(false);
    if (listenIndex + 1 >= listenQuestions.length) {
      setPhase("result");
    } else {
      const nextIdx = listenIndex + 1;
      setListenIndex(nextIdx);
      setListenAnswer("");
      setListenRevealed(false);
      setListenCorrect(null);
      setListenWarningKind(null);
      setListenGrammarMistake(false);
      if (isTTSSupported() && listenQuestions[nextIdx]) {
        speak(listenQuestions[nextIdx].correctWord);
      }
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleListenSkip = async () => {
    if (listenRevealed) return;
    const q = listenQuestions[listenIndex];
    if (!q) return;
    setIsSkipped(true);
    setListenAnswer("");
    setListenCorrect(false);
    setListenWarningKind(null);
    setListenGrammarMistake(false);
    setListenRevealed(true);
    try {
      await recordMistake({
        exerciseType: "listening",
        itemId: q.item.id,
        questionData: { correctWord: q.correctWord, item: q.item },
        userAnswer: "",
        correctAnswer: q.correctWord,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     KARIŞIK VE TEKİL KONUŞMA (SPEAKING) HANDLERLARI
     ======================================== */
  const handleMixedSpeakingMicToggle = async (sq: SpeakingQuestion) => {
    if (mixedRevealed) return;

    if (mixedSpeakingListening) {
      speakingAbortedRef.current = true;
      stopSpeechRecognition();
      setMixedSpeakingListening(false);
      return;
    }

    speakingAbortedRef.current = false;
    setMixedSpeakingListening(true);
    setMixedSpeakingError(null);

    try {
      const transcript = await recognizeSpeech("ru-RU");
      if (speakingAbortedRef.current) return;
      setMixedSpeakingListening(false);
      setMixedSpeakingTranscript(transcript);

      const isMatch = compareRussianSpeech(transcript, sq.targetText, sq.item.numberValue);
      if (isMatch) {
        await settleMixed(
          true,
          "speaking",
          sq.item.id,
          { targetText: sq.targetText, translation: sq.translation },
          transcript,
          sq.targetText
        );
      } else {
        setMixedIsCorrect(false);
        const expectedDisplay =
          sq.item.numberValue !== undefined && sq.item.numberValue !== null
            ? `${sq.item.numberValue} (${sq.targetText})`
            : sq.targetText;
        try {
          await recordMistake({
            exerciseType: "speaking",
            itemId: sq.item.id,
            questionData: { targetText: sq.targetText, translation: sq.translation, item: sq.item },
            userAnswer: transcript,
            correctAnswer: expectedDisplay,
          });
        } catch (err) {
          console.error("recordMistake error:", err);
        }
        getMistakeCount().then(setMistakeCount).catch(() => { });
      }
    } catch (err: unknown) {
      if (speakingAbortedRef.current) return;
      setMixedSpeakingListening(false);
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg === "not-allowed" || errMsg.includes("permission")) {
        setMixedSpeakingError(t.micPermissionDenied);
      } else if (errMsg === "no-speech") {
        setMixedSpeakingError(t.speechNotDetected);
      } else {
        setMixedSpeakingError(t.speechRecognitionError);
      }
    }
  };

  const handleSpeakingMicToggle = async () => {
    if (speakingRevealed) return;
    const q = speakingQuestions[speakingIndex];
    if (!q) return;

    if (speakingListening) {
      speakingAbortedRef.current = true;
      stopSpeechRecognition();
      setSpeakingListening(false);
      return;
    }

    speakingAbortedRef.current = false;
    setSpeakingListening(true);
    setSpeakingError(null);

    try {
      const transcript = await recognizeSpeech("ru-RU");
      if (speakingAbortedRef.current) return;
      setSpeakingListening(false);
      setSpeakingTranscript(transcript);

      const isMatch = compareRussianSpeech(transcript, q.targetText, q.item.numberValue);
      if (isMatch) {
        setSpeakingCorrect(true);
        setSpeakingRevealed(true);
        setScore((s) => s + 1);
        try {
          await removeMistakeByKey("speaking", q.item.id);
        } catch (err) {
          console.error("removeMistakeByKey error:", err);
        }
      } else {
        setSpeakingCorrect(false);
        const expectedDisplay =
          q.item.numberValue !== undefined && q.item.numberValue !== null
            ? `${q.item.numberValue} (${q.targetText})`
            : q.targetText;
        try {
          await recordMistake({
            exerciseType: "speaking",
            itemId: q.item.id,
            questionData: { targetText: q.targetText, translation: q.translation, item: q.item },
            userAnswer: transcript,
            correctAnswer: expectedDisplay,
          });
        } catch (err) {
          console.error("recordMistake error:", err);
        }
      }
      getMistakeCount().then(setMistakeCount).catch(() => { });
    } catch (err: unknown) {
      if (speakingAbortedRef.current) return;
      setSpeakingListening(false);
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg === "not-allowed" || errMsg.includes("permission")) {
        setSpeakingError(t.micPermissionDenied);
      } else if (errMsg === "no-speech") {
        setSpeakingError(t.speechNotDetected);
      } else {
        setSpeakingError(t.speechRecognitionError);
      }
    }
  };

  const handleSpeakingNext = () => {
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    setIsSkipped(false);
    if (speakingIndex + 1 >= speakingQuestions.length) {
      setPhase("result");
    } else {
      setSpeakingIndex((i) => i + 1);
      setSpeakingRevealed(false);
      setSpeakingCorrect(null);
      setSpeakingListening(false);
      setSpeakingTranscript("");
      setSpeakingError(null);
    }
  };

  const handleSpeakingSkip = async () => {
    if (speakingRevealed) return;
    const q = speakingQuestions[speakingIndex];
    if (!q) return;
    speakingAbortedRef.current = true;
    stopSpeechRecognition();
    setSpeakingListening(false);
    setSpeakingError(null);
    setSpeakingTranscript("");
    setIsSkipped(true);
    setSpeakingCorrect(false);
    setSpeakingRevealed(true);

    const expectedDisplay =
      q.item.numberValue !== undefined && q.item.numberValue !== null
        ? `${q.item.numberValue} (${q.targetText})`
        : q.targetText;
    try {
      await recordMistake({
        exerciseType: "speaking",
        itemId: q.item.id,
        questionData: { targetText: q.targetText, translation: q.translation, item: q.item },
        userAnswer: "",
        correctAnswer: expectedDisplay,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     TEKİL KELİME BANKASI (WORD BANK) HANDLERLARI
     ======================================== */
  const handleWbPickWord = (token: WordToken) => {
    if (wbRevealed) return;
    setWbBankTokens((prev) => prev.filter((t) => t.id !== token.id));
    setWbSelectedTokens((prev) => [...prev, token]);
  };

  const handleWbUnpickWord = (token: WordToken) => {
    if (wbRevealed) return;
    setWbSelectedTokens((prev) => prev.filter((t) => t.id !== token.id));
    setWbBankTokens((prev) => [...prev, token]);
  };

  const handleWbCheck = async () => {
    if (wbRevealed) return;
    const q = wbQuestions[wbIndex];
    if (!q) return;

    const selectedWords = wbSelectedTokens.map((t) => t.word);
    const isCorrect =
      selectedWords.length === q.targetWords.length &&
      selectedWords.every((w, i) => w === q.targetWords[i]);

    setWbIsCorrect(isCorrect);
    setWbRevealed(true);

    if (isCorrect) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey("wordBank", q.item.id);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({
          exerciseType: "wordBank",
          itemId: q.item.id,
          questionData: {
            targetSentence: q.targetSentence,
            hint: q.hint,
            targetWords: q.targetWords,
            shuffledWords: q.shuffledWords,
            item: q.item,
          },
          userAnswer: selectedWords.join(" "),
          correctAnswer: q.targetSentence,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleWbNext = () => {
    setIsSkipped(false);
    if (wbIndex + 1 >= wbQuestions.length) {
      setPhase("result");
    } else {
      const nextIdx = wbIndex + 1;
      setWbIndex(nextIdx);
      const nextQ = wbQuestions[nextIdx];
      setWbBankTokens(
        nextQ.shuffledWords.map((w, idx) => ({ id: `wb-${nextIdx}-${idx}-${w}`, word: w }))
      );
      setWbSelectedTokens([]);
      setWbRevealed(false);
      setWbIsCorrect(null);
    }
  };

  const handleWbSkip = async () => {
    if (wbRevealed) return;
    const q = wbQuestions[wbIndex];
    if (!q) return;
    setIsSkipped(true);
    setWbSelectedTokens([]);
    setWbBankTokens(
      q.shuffledWords.map((w, idx) => ({ id: `wb-skip-${wbIndex}-${idx}-${w}`, word: w }))
    );
    setWbIsCorrect(false);
    setWbRevealed(true);
    try {
      await recordMistake({
        exerciseType: "wordBank",
        itemId: q.item.id,
        questionData: {
          targetSentence: q.targetSentence,
          hint: q.hint,
          targetWords: q.targetWords,
          shuffledWords: q.shuffledWords,
          item: q.item,
        },
        userAnswer: "",
        correctAnswer: q.targetSentence,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /* ========================================
     TEKİL DİKTE (DICTATION) HANDLERLARI
     ======================================== */
  const handleDictPlay = () => {
    const q = dictQuestions[dictIndex];
    if (q) speak(q.targetSentence);
  };

  const handleDictPlaySlow = () => {
    const q = dictQuestions[dictIndex];
    if (q) speak(q.targetSentence, "ru-RU", { rate: 0.7 });
  };

  const handleDictCheck = async () => {
    if (dictRevealed || !dictAnswer.trim()) return;
    const q = dictQuestions[dictIndex];
    if (!q) return;

    const result = compareDictationAnswer(dictAnswer, q.targetSentence, q.item);
    setDictResult(result);
    setDictRevealed(true);

    if (result.isCorrect) {
      setScore((s) => s + 1);
      try {
        await removeMistakeByKey("dictation", q.item.id);
      } catch (err) {
        console.error("removeMistakeByKey error:", err);
      }
    } else {
      try {
        await recordMistake({
          exerciseType: "dictation",
          itemId: q.item.id,
          questionData: {
            targetSentence: q.targetSentence,
            translation: q.translation,
            wordCount: q.wordCount,
            item: q.item,
          },
          userAnswer: dictAnswer.trim(),
          correctAnswer: q.targetSentence,
        });
      } catch (err) {
        console.error("recordMistake error:", err);
      }
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  const handleDictNext = () => {
    setIsSkipped(false);
    if (dictIndex + 1 >= dictQuestions.length) {
      setPhase("result");
    } else {
      const nextIdx = dictIndex + 1;
      setDictIndex(nextIdx);
      setDictAnswer("");
      setDictRevealed(false);
      setDictResult(null);
      if (isTTSSupported() && dictQuestions[nextIdx]) {
        speak(dictQuestions[nextIdx].targetSentence);
      }
      setTimeout(() => dictTextareaRef.current?.focus(), 50);
    }
  };

  const handleDictSkip = async () => {
    if (dictRevealed) return;
    const q = dictQuestions[dictIndex];
    if (!q) return;
    setIsSkipped(true);
    setDictAnswer("");
    setDictResult(compareDictationAnswer("", q.targetSentence, q.item));
    setDictRevealed(true);
    try {
      await recordMistake({
        exerciseType: "dictation",
        itemId: q.item.id,
        questionData: {
          targetSentence: q.targetSentence,
          translation: q.translation,
          wordCount: q.wordCount,
          item: q.item,
        },
        userAnswer: "",
        correctAnswer: q.targetSentence,
      });
    } catch (err) {
      console.error("recordMistake error:", err);
    }
    getMistakeCount().then(setMistakeCount).catch(() => { });
  };

  /** Çoklu ünite tetikleyici buton metni */
  let triggerButtonText = "";
  if (isAllUnits) {
    triggerButtonText = uiLang === "tr" ? `Tüm Üniteler (${completedUnits.length} Ünite)` : `All Units (${completedUnits.length} Units)`;
  } else if (selectedUnits.length > 0) {
    triggerButtonText = uiLang === "tr" ? `${selectedUnits.length} Ünite Seçildi` : `${selectedUnits.length} Units Selected`;
  } else {
    triggerButtonText = uiLang === "tr" ? "Üniteleri Seç" : "Select Units";
  }

  const isSessionActive = phase === "active";

  /** Çoklu Ünite Seçici Bileşeni */
  const unitFilterSelector = (
    <div className="w-full max-w-3xl mx-auto mb-6 relative z-40">
      {isSessionActive ? (
        <div className="px-4 py-2.5 rounded-xl border border-border bg-card/60 backdrop-blur-sm flex items-center justify-between text-xs text-muted-foreground shadow-sm">
          <span className="font-medium text-foreground">
            {isAllUnits
              ? t.practicingAllUnits
              : `${selectedUnits.length} ${t.unit} (${t.practicingUnit})`}
          </span>
          <span className="text-[11px] bg-secondary px-2.5 py-0.5 rounded-full text-foreground/80 font-medium">
            {items.length} {uiLang === "tr" ? "kelime" : "words"}
          </span>
        </div>
      ) : (
        <div className="p-4 rounded-xl border border-border bg-card/80 backdrop-blur-sm flex flex-col gap-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-foreground">
                {uiLang === "tr" ? "Çalışılacak Üniteler" : "Units to Practice"}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5">
                {allUnlockedInPractice
                  ? `${t.allUnitsUnlockedHint} (${
                      isAllUnits ? completedUnits.length : selectedUnits.length
                    } / ${exerciseUnits.length} ${t.unit.toLowerCase()})`
                  : isAllUnits
                    ? (uiLang === "tr" ? `Tüm tamamlanan üniteler aktif (${completedUnits.length} / ${exerciseUnits.length} ünite)` : `All completed units active (${completedUnits.length} / ${exerciseUnits.length} units)`)
                    : (uiLang === "tr" ? `${selectedUnits.length} ünite seçildi` : `${selectedUnits.length} units selected`)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {allUnlockedInPractice ? (
                <button
                  type="button"
                  onClick={handleRevertUnlockedUnits}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.revertChanges}</span>
                </button>
              ) : hasLockedExerciseUnits ? (
                <button
                  type="button"
                  onClick={handleUnlockAllUnits}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors cursor-pointer shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.unlockAllUnits}</span>
                </button>
              ) : null}

              <div className="relative z-50" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  className="inline-flex items-center justify-between gap-3 px-4 py-2 text-sm font-medium rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors cursor-pointer w-full sm:w-auto min-w-[210px]"
                >
                  <span className="truncate">{triggerButtonText}</span>
                  <svg
                    className={`transition-transform duration-200 shrink-0 text-muted-foreground ${dropdownOpen ? "rotate-180" : ""}`}
                    style={{ width: "16px", height: "16px" }}
                    width={16}
                    height={16}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {dropdownOpen && (
                  <div
                    className="absolute right-0 left-0 sm:left-auto mt-2 sm:w-80 z-50 rounded-xl bg-popover bg-background border border-border p-3 shadow-2xl opacity-100"
                    style={{ backgroundColor: "var(--bg-card, #1a2234)" }}
                  >
                    {/* Tüm Üniteler seçeneği */}
                    <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-card-hover cursor-pointer transition-colors text-sm font-semibold text-foreground">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-border accent-accent cursor-pointer"
                        checked={isAllUnits}
                        onChange={(e) => handleToggleAllUnits(e.target.checked)}
                      />
                      <span className="flex-1">
                        {uiLang === "tr" ? "Tüm Üniteler" : "All Units"}
                      </span>
                      <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                        {completedUnits.length} {t.unit}
                      </span>
                    </label>

                    <div className="h-px bg-border my-2" />

                    {/* Ünite listesi — Alıştırma içeren tüm üniteler listelenir, kilitliler belirtilir */}
                    <div className="max-h-[300px] overflow-y-auto space-y-1 pr-1">
                      {exerciseUnits.map((u) => {
                        const isCompleted = completedUnitIds.has(u.id);
                        const checked = isCompleted && (isAllUnits || selectedUnits.includes(u.id));

                        return (
                          <label
                            key={u.id}
                            className={`flex items-center gap-3 p-2 rounded-lg transition-colors text-sm ${!isCompleted
                              ? "opacity-60 cursor-not-allowed bg-transparent text-muted-foreground"
                              : isAllUnits
                                ? "opacity-75 cursor-not-allowed bg-transparent text-foreground"
                                : "hover:bg-card-hover cursor-pointer text-foreground"
                              }`}
                            title={!isCompleted ? t.mustCompleteLessonFirst : undefined}
                          >
                            <input
                              type="checkbox"
                              className="w-4 h-4 rounded border-border accent-accent cursor-pointer disabled:cursor-not-allowed"
                              checked={checked}
                              disabled={!isCompleted || isAllUnits}
                              onChange={() => isCompleted && handleToggleUnit(u.id)}
                            />
                            <span className="flex-1 truncate flex items-center gap-2">
                              <span className={!isCompleted ? "text-muted-foreground" : "text-foreground"}>
                                {getUnitTitle(u, uiLang)}
                              </span>
                              {!isCompleted && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" title={t.locked}>
                                  <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  <span className="text-[10px]">({t.locked})</span>
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] text-muted-foreground bg-secondary px-1.5 py-0.5 rounded">
                              {u.level}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="mt-3 pt-2 border-t border-border flex items-center justify-between gap-2">
                      {allUnlockedInPractice ? (
                        <button
                          type="button"
                          onClick={handleRevertUnlockedUnits}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.revertChanges}</span>
                        </button>
                      ) : hasLockedExerciseUnits ? (
                        <button
                          type="button"
                          onClick={handleUnlockAllUnits}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.unlockAllUnits}</span>
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-accent text-white hover:opacity-90 transition-opacity cursor-pointer"
                        onClick={() => setDropdownOpen(false)}
                      >
                        {uiLang === "tr" ? "Tamam" : "Done"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  /* ========================================
     RENDER — Yükleniyor
     ======================================== */
  if (loading) {
    return (
      <div className="page-container">
        <div className="review-loading">...</div>
      </div>
    );
  }

  /* ========================================
     RENDER — Sonuç ekranı
     ======================================== */
  if (phase === "result") {
    const total =
      exerciseType === "mixed"
        ? mixedQuestions.length
        : exerciseType === "multipleChoice"
          ? mcQuestions.length
          : exerciseType === "fillBlank"
            ? fbQuestions.length
            : exerciseType === "matching"
              ? (matchData?.pairs.length ?? 0)
              : exerciseType === "listening"
                ? listenQuestions.length
                : exerciseType === "speaking"
                  ? speakingQuestions.length
                  : exerciseType === "dictation"
                    ? dictQuestions.length
                    : wbQuestions.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;

    return (
      <div className="page-container">
        {unitFilterSelector}
        <div className="practice-result">
          <div className="practice-result-icon">
            {pct >= 80 ? (
              <Trophy className="w-16 h-16 text-yellow-500 mx-auto" />
            ) : pct >= 50 ? (
              <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
            ) : (
              <BookOpen className="w-16 h-16 text-blue-500 mx-auto" />
            )}
          </div>
          <h2 className="practice-result-title">{t.exerciseComplete}</h2>
          <p className="practice-result-score">
            {t.yourScore}: {score} / {total} ({pct}%)
          </p>
          <div className="practice-result-actions">
            <button
              className="practice-btn practice-btn-primary"
              onClick={() => {
                setPhase("select");
                setScore(0);
              }}
            >
              {t.tryAgain}
            </button>
            {mistakeCount > 0 && (
              <Link href="/practice/mistakes" className="practice-btn practice-btn-secondary">
                {t.startMistakesReview} ({mistakeCount})
              </Link>
            )}
            <Link href="/" className="practice-btn practice-btn-secondary">
              {t.backToHome}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ========================================
     RENDER — Tür seçimi
     ======================================== */
  if (phase === "select") {
    const hasWordBankItems = items.some((i) => {
      const hasRu = Boolean(i.exampleRu && i.exampleRu.trim().length > 0);
      const trans = translationLang === "tr" ? i.exampleTr : i.exampleEn || i.exampleTr;
      return hasRu && Boolean(trans && trans.trim().length > 0);
    });

    const hasDictationItems = items.some((i) => {
      if (!i.exampleRu || !i.exampleRu.trim()) return false;
      const rawCount = i.exampleRu.trim().split(/\s+/).filter(Boolean).length;
      return rawCount >= 3 && countDictationWords(i.exampleRu) >= 3;
    });

    const mixedEligibleTypes: { key: ExerciseType; label: string; icon: React.ReactNode; desc: string }[] = [
      { key: "multipleChoice", label: t.multipleChoice, icon: <Type className="w-6 h-6 text-foreground" />, desc: t.chooseAnswer },
      { key: "fillBlank", label: t.fillBlank, icon: <PenLine className="w-6 h-6 text-foreground" />, desc: t.typeYourAnswer },
      { key: "matching", label: t.matching, icon: <Link2 className="w-6 h-6 text-foreground" />, desc: t.matchPairs },
      { key: "listening", label: t.listening, icon: <Headphones className="w-6 h-6 text-foreground" />, desc: t.listenAndType },
      { key: "speaking", label: t.speaking, icon: <Mic className="w-6 h-6 text-foreground" />, desc: t.speakNow },
      { key: "wordBank", label: t.sentenceBuilder, icon: <Blocks className="w-6 h-6 text-foreground" />, desc: t.tapWordsInOrder },
    ];

    const types: { key: ExerciseType; label: string; icon: React.ReactNode; desc: string }[] = [
      ...mixedEligibleTypes,
      { key: "dictation", label: t.dictation, icon: <PenLine className="w-6 h-6 text-foreground" />, desc: t.dictationDesc },
    ];

    const hasEnoughItems = items.length >= 2;
    const isSelectedModeUnavailable =
      (exerciseType === "mixed" && selectedMixedModes.length < 2) ||
      (exerciseType === "listening" && !ttsSupported) ||
      (exerciseType === "speaking" && !speechSupported) ||
      (exerciseType === "wordBank" && !hasWordBankItems) ||
      (exerciseType === "dictation" && (!ttsSupported || !hasDictationItems));

    return (
      <div className="page-container">
        <Link href="/" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.backToHome}
        </Link>

        {unitFilterSelector}

        {/* Soru Sayısı Seçici */}
        <div className="w-full max-w-3xl mx-auto mb-6 p-4 rounded-xl border border-border bg-card/80 backdrop-blur-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm relative z-0">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground">
              {t.questionCount}
            </span>
            <span className="text-xs text-muted-foreground mt-0.5">
              {t.questionCountTooltip}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[10, 15, 20, 30, 40, 50].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setQuestionCount(cnt)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${questionCount === cnt
                  ? "bg-accent text-white shadow-sm ring-2 ring-accent/30"
                  : "bg-secondary text-foreground/80 hover:bg-secondary/80 hover:text-foreground border border-border"
                  }`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        <div className="page-header text-center sm:text-left mb-6">
          <h1 className="page-title">{t.practiceTitle}</h1>
          <p className="page-subtitle">{t.practiceDesc}</p>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-text">{t.noExercisesForUnit}</p>
            {!allUnlockedInPractice && hasLockedExerciseUnits && (
              <div className="mt-4 flex flex-col items-center gap-2.5">
                <p className="text-xs text-muted-foreground max-w-md text-center">
                  {t.unlockAllEmptyHint}
                </p>
                <button
                  type="button"
                  onClick={handleUnlockAllUnits}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-accent text-white hover:opacity-90 transition-opacity cursor-pointer shadow-sm"
                >
                  <Unlock className="w-4 h-4 shrink-0" />
                  <span>{t.unlockAllUnits}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Kartlar Izgarası (Grid Layout) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 w-full max-w-3xl mx-auto">
              {/* Karışık Mod (Mixed Mode) Kartı — Tam Genişlik */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setExerciseType("mixed")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setExerciseType("mixed");
                }}
                className={`col-span-full p-6 rounded-2xl border-2 transition-all cursor-pointer flex flex-col items-center text-center gap-2.5 ${exerciseType === "mixed"
                  ? "border-accent bg-accent/10 shadow-lg ring-2 ring-accent/30"
                  : "border-border bg-card hover:bg-card-hover hover:border-accent/40"
                  }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center shadow-inner mb-0.5 text-accent">
                  <Shuffle className="w-7 h-7" />
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-center">
                  <h3 className="text-xl font-bold text-foreground">{t.mixedMode}</h3>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-accent text-white">
                    {questionCount} {t.questionsLabel}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMixedModesDialogOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent/15 text-accent hover:bg-accent/25 border border-accent/30 transition-all cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{t.selectModes} ({selectedMixedModes.length}/6)</span>
                  </button>
                </div>
                <p className="text-sm text-muted-foreground max-w-lg">
                  {t.mixedModeDesc}
                </p>
                {selectedMixedModes.length < 2 && (
                  <span className="text-xs font-semibold text-rose-500 animate-pulse">
                    {t.selectAtLeastTwoModes}
                  </span>
                )}
              </div>

              {/* 7 Tekil Alıştırma Kartı (Dikte dahil) */}
              {types.map((tp) => {
                const isSelected = exerciseType === tp.key;
                const isDisabled =
                  (tp.key === "listening" && !ttsSupported) ||
                  (tp.key === "speaking" && !speechSupported) ||
                  (tp.key === "wordBank" && !hasWordBankItems) ||
                  (tp.key === "dictation" && (!ttsSupported || !hasDictationItems));

                return (
                  <div
                    key={tp.key}
                    role="button"
                    tabIndex={isDisabled ? -1 : 0}
                    onClick={() => !isDisabled && setExerciseType(tp.key)}
                    onKeyDown={(e) => {
                      if (!isDisabled && (e.key === "Enter" || e.key === " ")) {
                        setExerciseType(tp.key);
                      }
                    }}
                    className={`col-span-1 p-6 rounded-2xl border-2 transition-all flex flex-col items-center text-center gap-2 ${isDisabled
                      ? "opacity-50 cursor-not-allowed border-border bg-card/40"
                      : isSelected
                        ? "border-accent bg-accent/10 shadow-lg ring-2 ring-accent/30 cursor-pointer"
                        : "border-border bg-card hover:bg-card-hover hover:border-accent/40 cursor-pointer"
                      }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center text-2xl mb-0.5">
                      {tp.icon}
                    </div>
                    <h3 className="text-lg font-bold text-foreground">{tp.label}</h3>
                    <p className="text-xs text-muted-foreground">{tp.desc}</p>
                    {isDisabled && (
                      <span className="text-[11px] text-amber-500 font-medium mt-1">
                        {tp.key === "speaking"
                          ? t.micNotSupported
                          : tp.key === "wordBank"
                            ? t.noExampleSentences
                            : tp.key === "dictation"
                              ? !ttsSupported
                                ? t.ttsNotSupported
                                : t.noExampleSentences
                              : t.ttsNotSupported}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Sabit (Sticky) Başlat Butonu Alanı (Faz 11.9: Şeffaf Arka Plan) */}
            <div className="sticky bottom-6 z-40 w-full max-w-md mx-auto my-6 px-4 flex flex-col items-center gap-2 pointer-events-none">
              <button
                type="button"
                className={`pointer-events-auto w-full py-4 px-8 text-lg font-bold rounded-xl text-white transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer ${!hasEnoughItems || isSelectedModeUnavailable
                  ? "bg-muted text-muted-foreground opacity-60 cursor-not-allowed shadow-none"
                  : "bg-accent hover:opacity-95 shadow-lg shadow-accent/50 hover:shadow-xl hover:shadow-accent/60 active:scale-[0.99] animate-pulse"
                  }`}
                onClick={startExercise}
                disabled={!hasEnoughItems || isSelectedModeUnavailable}
              >
                <span>{t.start}</span>
              </button>
              {exerciseType === "mixed" && selectedMixedModes.length < 2 && (
                <p className="pointer-events-auto text-xs font-semibold text-rose-500 animate-pulse text-center">
                  {t.selectAtLeastTwoModes}
                </p>
              )}
            </div>

            {/* Karışık Mod Seçimi Modal (Faz 11.7 — Dikte dahil edilmez) */}
            <Dialog open={isMixedModesDialogOpen} onOpenChange={setIsMixedModesDialogOpen}>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>{t.mixedModesModalTitle}</DialogTitle>
                  <DialogDescription>{t.mixedModesModalDesc}</DialogDescription>
                </DialogHeader>

                <div className="space-y-2.5 my-2">
                  {mixedEligibleTypes.map((tp) => {
                    const isChecked = selectedMixedModes.includes(tp.key);
                    return (
                      <div
                        key={tp.key}
                        onClick={() => toggleMixedMode(tp.key)}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer select-none ${isChecked
                          ? "border-accent bg-accent/10 shadow-sm"
                          : "border-border bg-card/60 hover:bg-card hover:border-accent/30 opacity-70"
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${isChecked
                              ? "bg-accent text-white"
                              : "bg-secondary text-muted-foreground"
                              }`}
                          >
                            {tp.icon}
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-foreground">
                              {tp.label}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {tp.desc}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => { }}
                          className="w-4 h-4 rounded border-border text-accent focus:ring-accent cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {selectedMixedModes.length < 2 && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold text-center">
                    {t.selectAtLeastTwoModes}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-muted-foreground font-medium">
                    {selectedMixedModes.length === 6
                      ? t.allModesSelected
                      : `${selectedMixedModes.length} / 6 ${t.modesSelectedCount}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMixedModesDialogOpen(false)}
                    className="px-5 py-2 text-xs font-semibold rounded-lg bg-accent text-white hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {t.done}
                  </button>
                </div>
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Bağımsız Özel Modlar: SpeedType (Ünite tamamlamadan bağımsız her zaman görünür) */}
        <div className="w-full max-w-3xl mx-auto my-8 px-4">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-border/60" />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground/80">
              {uiLang === "tr" ? "Özel Araçlar" : "Special Tools"}
            </span>
            <div className="h-px flex-1 bg-border/60" />
          </div>

          <div className="grid grid-cols-1 gap-4">
            <Link
              href="/speed-type"
              className="p-5 rounded-2xl border border-border bg-card/90 hover:bg-card hover:border-accent/50 shadow-sm transition-all duration-200 flex items-start gap-4 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-accent group-hover:text-white transition-all">
                <Zap className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-foreground group-hover:text-accent transition-colors">
                    {t.speedType}
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  {t.speedTypeDesc}
                </p>
              </div>
            </Link>
          </div>
        </div>

        {/* Yanlışlarım Banner */}
        <div className="w-full max-w-sm mx-auto mb-10 flex justify-center">
          {mistakeCount > 0 ? (
            <Link
              href="/practice/mistakes"
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors text-sm font-medium"
            >
              <svg
                className="w-4 h-4 shrink-0"
                style={{ width: "16px", height: "16px" }}
                width={16}
                height={16}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
              </svg>
              <span>{t.myMistakes} ({mistakeCount})</span>
            </Link>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-card/60 text-muted-foreground text-xs">
              <svg
                className="w-4 h-4 shrink-0 text-muted-foreground"
                style={{ width: "16px", height: "16px" }}
                width={16}
                height={16}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{t.noMistakes}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ========================================
     RENDER — KARIŞIK MOD (MIXED)
     ======================================== */
  const renderSkipButton = (onSkip: () => void) => (
    <button
      type="button"
      onClick={onSkip}
      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors cursor-pointer shrink-0"
    >
      <SkipForward className="w-3.5 h-3.5" />
      <span>{t.skip}</span>
    </button>
  );

  const renderQuestionUnitBadge = (unitId?: string) => {
    if (!unitId) return null;
    const u = getUnitById(unitId);
    if (!u) return null;
    return (
      <span className="absolute top-3 left-3 sm:top-4 sm:left-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25 max-w-[calc(100%-1.5rem)] sm:max-w-[calc(100%-2rem)]">
        <BookOpen className="w-3.5 h-3.5 shrink-0" />
        <span className="px-1.5 py-0.5 rounded bg-accent/15 text-[10px] font-bold leading-none shrink-0">
          {u.level}
        </span>
        <span className="truncate">{getUnitTitle(u, uiLang)}</span>
      </span>
    );
  };

  const renderProgressRow = (
    progressLabel: string,
    modeBadgeLabel: string,
    skipHandler?: () => void
  ) => (
    <div className="practice-progress-row gap-2">
      <span className="review-progress shrink-0">{progressLabel}</span>
      <div className="flex items-center justify-end gap-2 min-w-0">
        <span className="practice-type-badge truncate">{modeBadgeLabel}</span>
        {skipHandler && renderSkipButton(skipHandler)}
      </div>
    </div>
  );

  if (exerciseType === "mixed" && mixedQuestions.length > 0) {
    const q = mixedQuestions[mixedIndex];

    const handleMixedSkip = async () => {
      if (mixedRevealed) return;
      setIsSkipped(true);

      if (q.kind === "multipleChoice") {
        const mc = q.data;
        setMixedMcSelected(null);
        await settleMixed(
          false,
          "multipleChoice",
          mc.item.id,
          {
            question: mc.question,
            options: mc.options,
            correctIndex: mc.correctIndex,
            direction: mc.direction,
            variant: mc.variant,
            hint: mc.hint,
          },
          "",
          mc.options[mc.correctIndex]
        );
      } else if (q.kind === "fillBlank") {
        const fb = q.data;
        setMixedAnswer("");
        await settleMixed(
          false,
          "fillBlank",
          fb.item.id,
          {
            sentenceWithBlank: fb.sentenceWithBlank,
            correctWord: fb.correctWord,
            acceptedBaseWord: fb.acceptedBaseWord,
            hint: fb.hint,
            fullTranslation: fb.fullTranslation,
          },
          "",
          fb.correctWord
        );
      } else if (q.kind === "matching") {
        clearMatchTimers();
        setMixedMatchLeft(null);
        setMixedMatchRight(null);
        setMixedMatchWrong(false);
        setMixedMatchHadError(true);
        setMixedIsCorrect(false);
        setMixedRevealed(true);

        const unmatched = q.data.pairs.filter((p) => !mixedMatchedIds.has(p.id));
        for (const pair of unmatched) {
          try {
            await recordMistake({
              exerciseType: "matching",
              itemId: pair.id,
              questionData: { ru: pair.ru, translation: pair.translation },
              userAnswer: "",
              correctAnswer: pair.translation,
            });
          } catch (err) {
            console.error("recordMistake error:", err);
          }
        }
        getMistakeCount().then(setMistakeCount).catch(() => { });
      } else if (q.kind === "listening") {
        const lis = q.data;
        setMixedAnswer("");
        await settleMixed(
          false,
          "listening",
          lis.item.id,
          { correctWord: lis.correctWord },
          "",
          lis.correctWord
        );
      } else if (q.kind === "speaking") {
        const sq = q.data;
        speakingAbortedRef.current = true;
        stopSpeechRecognition();
        setMixedSpeakingListening(false);
        setMixedSpeakingError(null);
        setMixedSpeakingTranscript("");
        const expectedDisplay =
          sq.item.numberValue !== undefined && sq.item.numberValue !== null
            ? `${sq.item.numberValue} (${sq.targetText})`
            : sq.targetText;
        await settleMixed(
          false,
          "speaking",
          sq.item.id,
          { targetText: sq.targetText, translation: sq.translation, item: sq.item },
          "",
          expectedDisplay
        );
      } else if (q.kind === "wordBank") {
        const wb = q.data;
        setMixedWbSelectedTokens([]);
        setMixedWbBankTokens(
          wb.shuffledWords.map((w, idx) => ({ id: `m-wb-skip-${idx}-${w}`, word: w }))
        );
        await settleMixed(
          false,
          "wordBank",
          wb.item.id,
          {
            targetSentence: wb.targetSentence,
            hint: wb.hint,
            targetWords: wb.targetWords,
            shuffledWords: wb.shuffledWords,
          },
          "",
          wb.targetSentence
        );
      }
    };

    const typeLabel =
      q.kind === "multipleChoice"
        ? t.multipleChoice
        : q.kind === "fillBlank"
          ? t.fillBlank
          : q.kind === "matching"
            ? t.matching
            : q.kind === "listening"
              ? t.listening
              : q.kind === "speaking"
                ? t.speaking
                : t.sentenceBuilder;

    const mixedHeader = (
      <>
        {unitFilterSelector}
        {renderProgressRow(
          `${mixedIndex + 1} / ${mixedQuestions.length}`,
          `${t.mixedMode} — ${typeLabel}`,
          !mixedRevealed ? handleMixedSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(mixedIndex / mixedQuestions.length) * 100}%` }} />
        </div>
      </>
    );

    const mixedWrongLabel = isSkipped
      ? `${t.skipped} (${t.wrong})`
      : mixedGrammarMistake
        ? t.notQuite
        : t.wrong;

    const getWarningMessage = (kind: AnswerWarningKind) =>
      kind === "conjugation" ? t.correctWithConjugationWarning : t.correctWithSignWarning;

    const mixedFeedback = (item: Item | null, wrongText?: string, userAnswerText?: string) => (
      <div className="practice-feedback">
        <div>
          <span
            className={
              mixedIsCorrect
                ? mixedWarningKind
                  ? "feedback-warning"
                  : "feedback-correct"
                : mixedGrammarMistake
                  ? "feedback-not-quite"
                  : "feedback-wrong"
            }
          >
            {mixedIsCorrect
              ? mixedWarningKind
                ? getWarningMessage(mixedWarningKind)
                : t.correct
              : wrongText
                ? `${mixedWrongLabel} — ${t.showCorrect}: ${wrongText}`
                : mixedWrongLabel}
          </span>
          {mixedIsCorrect && mixedWarningKind && wrongText && (
            <div className="mt-1 text-sm">
              {renderAnswerWarningDiff(userAnswerText ?? mixedAnswer, wrongText, mixedWarningKind)}
            </div>
          )}
          {item && (
            <span className="feedback-meaning">
              {" "} — {item.ru} {t.meaningEquals} {getMeaning(item, translationLang)}
            </span>
          )}
          {item && shouldShowPronunciation(mixedRevealed) && (
            <PronunciationText item={item} className="pronunciation-inline" />
          )}
          {!mixedIsCorrect && mixedGrammarMistake && item && wrongText && (
            <WordGrammarTableButton
              item={item}
              userAnswer={userAnswerText ?? mixedAnswer}
              correctAnswer={wrongText}
            />
          )}
        </div>
        <button className="practice-btn practice-btn-primary" onClick={handleMixedNext}>
          {t.next}
        </button>
      </div>
    );

    // Mixed — Çoktan Seçmeli
    if (q.kind === "multipleChoice") {
      const mc = q.data;
      const isSentenceBlank = mc.variant === "sentenceBlank";
      const ruQuestion = mc.direction !== "target-to-ru" || isSentenceBlank;

      const handleSelect = async (idx: number) => {
        if (mixedRevealed) return;
        setMixedMcSelected(idx);
        await settleMixed(
          idx === mc.correctIndex,
          "multipleChoice",
          mc.item.id,
          {
            question: mc.question,
            options: mc.options,
            correctIndex: mc.correctIndex,
            direction: mc.direction,
            variant: mc.variant,
            hint: mc.hint,
          },
          mc.options[idx],
          mc.options[mc.correctIndex]
        );
      };

      return (
        <div className="page-container">
          {mixedHeader}
          <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
            {renderQuestionUnitBadge(mc.item.unitId)}
            <div className={ruQuestion ? "flashcard-ru" : "flashcard-ru flashcard-target"} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
              <span>
                {isSentenceBlank
                  ? renderSentenceWithBlank(
                    mc.question,
                    mixedRevealed,
                    mixedMcSelected === mc.correctIndex,
                    mc.options[mc.correctIndex],
                    mixedMcSelected !== null && mixedMcSelected !== mc.correctIndex ? mc.options[mixedMcSelected] : undefined
                  )
                  : mc.question}
              </span>
              {ruQuestion && (
                <SpeakButton
                  text={
                    isSentenceBlank && mixedRevealed
                      ? mc.question.replace(/_{2,}/g, mc.options[mc.correctIndex])
                      : mc.question
                  }
                  size="sm"
                />
              )}
            </div>
            {isSentenceBlank && mc.hint && (
              <p className="practice-hint">
                {renderMcHint(mc.hint, mixedRevealed, mixedMcSelected === mc.correctIndex)}
              </p>
            )}
            {!isSentenceBlank && ruQuestion && shouldShowPronunciation(mixedRevealed) && <PronunciationText item={mc.item} />}
            <p className="practice-instruction">
              {isSentenceBlank ? t.chooseAnswer : ruQuestion ? t.chooseAnswer : t.chooseRussian}
            </p>
          </div>
          <div className="mc-options">
            {mc.options.map((opt, idx) => {
              let cls = "mc-option";
              if (mixedRevealed) {
                if (idx === mc.correctIndex) cls += " mc-option-correct";
                else if (idx === mixedMcSelected) cls += " mc-option-wrong";
              } else if (idx === mixedMcSelected) {
                cls += " mc-option-selected";
              }
              return (
                <button key={idx} className={cls} onClick={() => handleSelect(idx)} disabled={mixedRevealed}>
                  {opt}
                </button>
              );
            })}
          </div>
          {mixedRevealed && mixedFeedback(mc.item)}
        </div>
      );
    }

    // Mixed — Boşluk Doldurma
    if (q.kind === "fillBlank") {
      const fb = q.data;
      const handleCheck = async () => {
        if (mixedRevealed) return;
        const { isCorrect, warningKind, isGrammarMistake } = compareRussianAnswer(
          mixedAnswer,
          fb.correctWord,
          fb.acceptedBaseWord,
          fb.item
        );
        await settleMixed(
          isCorrect,
          "fillBlank",
          fb.item.id,
          {
            sentenceWithBlank: fb.sentenceWithBlank,
            correctWord: fb.correctWord,
            acceptedBaseWord: fb.acceptedBaseWord,
            hint: fb.hint,
            fullTranslation: fb.fullTranslation,
          },
          mixedAnswer.trim(),
          fb.correctWord,
          warningKind,
          isGrammarMistake
        );
      };

      return (
        <div className="page-container">
          {mixedHeader}
          <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
            {renderQuestionUnitBadge(fb.item.unitId)}
            <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
              <span>
                {renderSentenceWithBlank(
                  fb.sentenceWithBlank,
                  mixedRevealed,
                  mixedIsCorrect,
                  fb.correctWord,
                  mixedAnswer,
                  mixedWarningKind,
                  mixedGrammarMistake
                )}
              </span>
              <SpeakButton
                text={mixedRevealed ? fb.sentenceWithBlank.replace(/_{2,}/g, fb.correctWord) : fb.sentenceWithBlank}
                size="sm"
              />
            </div>
            {shouldShowPronunciation(mixedRevealed) && <PronunciationText item={fb.item} />}
            {(fb.fullTranslation || fb.hintSentence) && (
              <p className="practice-hint">
                {renderHighlightedText(fb.fullTranslation || fb.hintSentence, mixedRevealed)}
              </p>
            )}
          </div>
          <div className="practice-input-row">
            <input
              ref={inputRef}
              type="text"
              className={`practice-input${
                mixedRevealed && mixedWarningKind
                  ? " practice-input-warning"
                  : mixedRevealed && mixedGrammarMistake
                    ? " practice-input-not-quite"
                    : ""
              }`}
              value={mixedAnswer}
              onChange={(e) => setMixedAnswer(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !mixedRevealed) handleCheck(); }}
              placeholder={t.typeYourAnswer}
              disabled={mixedRevealed}
              autoFocus
            />
            {!mixedRevealed && (
              <button className="practice-btn practice-btn-primary" onClick={handleCheck}>{t.check}</button>
            )}
          </div>
          {mixedRevealed && mixedFeedback(fb.item, fb.correctWord, mixedAnswer)}
        </div>
      );
    }

    // Mixed — Eşleştirme
    if (q.kind === "matching") {
      const pairs = q.data.pairs;

      const tryMatch = async (leftId: string, rightId: string) => {
        if (leftId === rightId) {
          const updated = new Set(mixedMatchedIds);
          updated.add(leftId);
          setMixedMatchedIds(updated);
          setMixedMatchLeft(null);
          setMixedMatchRight(null);
          await removeMistakeByKey("matching", leftId);

          if (updated.size >= pairs.length) {
            const correct = !mixedMatchHadError;
            setMixedIsCorrect(correct);
            setMixedRevealed(true);
            if (correct) setScore((s) => s + 1);
          }
        } else {
          setMixedMatchWrong(true);
          setMixedMatchHadError(true);
          const leftPair = pairs.find((p) => p.id === leftId);
          const rightPair = pairs.find((p) => p.id === rightId);
          if (leftPair) {
            try {
              await recordMistake({
                exerciseType: "matching",
                itemId: leftPair.id,
                questionData: { ru: leftPair.ru, translation: leftPair.translation },
                userAnswer: rightPair?.translation || "",
                correctAnswer: leftPair.translation,
              });
            } catch (err) {
              console.error("recordMistake error:", err);
            }
            getMistakeCount().then(setMistakeCount).catch(() => { });
          }
          if (mixedMatchWrongTimerRef.current !== null) {
            clearTimeout(mixedMatchWrongTimerRef.current);
          }
          mixedMatchWrongTimerRef.current = setTimeout(() => {
            mixedMatchWrongTimerRef.current = null;
            setMixedMatchLeft(null);
            setMixedMatchRight(null);
            setMixedMatchWrong(false);
          }, 600);
        }
      };

      const handleLeft = (id: string) => {
        if (mixedMatchedIds.has(id) || mixedRevealed) return;
        setMixedMatchLeft(id);
        setMixedMatchWrong(false);
        if (Boolean(showPronunciation) && isTTSSupported()) {
          const pair = pairs.find((p) => p.id === id);
          if (pair?.ru) speak(pair.ru, "ru-RU");
        }
        if (mixedMatchRight !== null) tryMatch(id, mixedMatchRight);
      };

      const handleRight = (id: string) => {
        if (mixedMatchedIds.has(id) || mixedRevealed) return;
        setMixedMatchRight(id);
        setMixedMatchWrong(false);
        if (mixedMatchLeft !== null) tryMatch(mixedMatchLeft, id);
      };

      return (
        <div className="page-container">
          {mixedHeader}
          <p className="practice-instruction" style={{ textAlign: "center", marginBottom: "1.5rem" }}>{t.matchPairs}</p>
          <div className={`match-grid ${pairs.length > 4 ? "match-grid-compact" : ""}`}>
            <div className="match-column">
              {pairs.map((p) => {
                const done = mixedMatchedIds.has(p.id);
                let cls = "match-item";
                if (done) cls += " match-item-matched";
                else if (mixedMatchLeft === p.id) cls += mixedMatchWrong ? " match-item-wrong" : " match-item-selected";
                return (
                  <button key={p.id} className={cls} onClick={() => handleLeft(p.id)} disabled={done || mixedRevealed}>
                    {p.ru}
                  </button>
                );
              })}
            </div>
            <div className="match-column">
              {mixedMatchRightOrder.map((it) => {
                const done = mixedMatchedIds.has(it.id);
                let cls = "match-item";
                if (done) cls += " match-item-matched";
                else if (mixedMatchRight === it.id) cls += mixedMatchWrong ? " match-item-wrong" : " match-item-selected";
                return (
                  <button key={`r-${it.id}`} className={cls} onClick={() => handleRight(it.id)} disabled={done || mixedRevealed}>
                    {it.translation}
                  </button>
                );
              })}
            </div>
          </div>
          {mixedRevealed && (
            <div className="practice-feedback" style={{ marginTop: "1.5rem" }}>
              <div>
                <span className={mixedIsCorrect ? "feedback-correct" : "feedback-wrong"}>
                  {mixedIsCorrect ? t.correct : mixedWrongLabel}
                </span>
                {isSkipped && (
                  <div className="text-xs text-muted-foreground mt-1.5 space-y-0.5">
                    {pairs.map((p) => (
                      <div key={p.id}>
                        {p.ru} {t.meaningEquals} {p.translation}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button className="practice-btn practice-btn-primary" onClick={handleMixedNext}>
                {t.next}
              </button>
            </div>
          )}
        </div>
      );
    }

    // Mixed — Dinleme
    if (q.kind === "listening") {
      const lis = q.data;
      const handlePlay = () => speak(lis.correctWord);
      const handleCheck = async () => {
        if (mixedRevealed) return;
        const { isCorrect, warningKind, isGrammarMistake } = compareRussianAnswer(
          mixedAnswer,
          lis.correctWord,
          undefined,
          lis.item
        );
        await settleMixed(
          isCorrect,
          "listening",
          lis.item.id,
          { correctWord: lis.correctWord },
          mixedAnswer.trim(),
          lis.correctWord,
          warningKind,
          isGrammarMistake
        );
      };

      return (
        <div className="page-container">
          {mixedHeader}
          <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
            {renderQuestionUnitBadge(lis.item.unitId)}
            <div className="listen-btns">
              <button className="listen-play-btn" onClick={handlePlay}>
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} width={28} height={28}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6.5 8.5l5-4v15l-5-4H4a1 1 0 01-1-1v-5a1 1 0 011-1h2.5z" />
                </svg>
                {t.play}
              </button>
              <button className="listen-replay-btn" onClick={handlePlay}>{t.replay}</button>
            </div>
            <p className="practice-instruction">{t.listenAndType}</p>
          </div>
          <div className="practice-input-row">
            <input
              ref={inputRef}
              type="text"
              className={`practice-input${
                mixedRevealed && mixedWarningKind
                  ? " practice-input-warning"
                  : mixedRevealed && mixedGrammarMistake
                    ? " practice-input-not-quite"
                    : ""
              }`}
              value={mixedAnswer}
              onChange={(e) => setMixedAnswer(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !mixedRevealed) handleCheck(); }}
              placeholder={t.typeYourAnswer}
              disabled={mixedRevealed}
              autoFocus
            />
            {!mixedRevealed && (
              <button className="practice-btn practice-btn-primary" onClick={handleCheck}>{t.check}</button>
            )}
          </div>
          {mixedRevealed && mixedFeedback(lis.item, lis.correctWord, mixedAnswer)}
        </div>
      );
    }

    // Mixed — Konuşma (Speaking)
    if (q.kind === "speaking") {
      const sq = q.data;

      const isNumber = sq.item.numberValue !== undefined && sq.item.numberValue !== null;
      const targetDisplay = isNumber ? `${sq.item.numberValue} (${sq.targetText})` : sq.targetText;

      return (
        <div className="page-container">
          {mixedHeader}
          <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
            {renderQuestionUnitBadge(sq.item.unitId)}
            <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
              <span>{targetDisplay}</span>
              <SpeakButton text={sq.targetText} size="sm" />
            </div>
            <p className="practice-hint">{sq.translation}</p>
            {shouldShowPronunciation(mixedRevealed || mixedIsCorrect !== null) && (
              <PronunciationText item={sq.item} />
            )}
          </div>

          <div className="flex flex-col items-center justify-center gap-4 my-6">
            <button
              type="button"
              onClick={() => handleMixedSpeakingMicToggle(sq)}
              disabled={mixedRevealed}
              className={`px-6 py-3.5 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all cursor-pointer shadow-md ${mixedSpeakingListening
                ? "bg-rose-600 text-white animate-pulse ring-4 ring-rose-500/30 hover:bg-rose-700"
                : mixedRevealed && mixedIsCorrect === true
                  ? "bg-emerald-600 text-white cursor-default"
                  : mixedRevealed
                    ? "bg-secondary text-muted-foreground opacity-60 cursor-not-allowed"
                    : "bg-accent text-white hover:opacity-95 ring-2 ring-accent/30"
                }`}
            >
              <Mic className={`w-5 h-5 ${mixedSpeakingListening ? "animate-bounce" : ""}`} />
              <span>
                {mixedSpeakingListening
                  ? t.listeningState
                  : mixedIsCorrect === false
                    ? t.tryAgain
                    : t.startSpeaking}
              </span>
            </button>

            <button
              type="button"
              onClick={() => speak(sq.targetText)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 transition-colors cursor-pointer border border-border"
            >
              <Volume2 className="w-4 h-4 text-accent" />
              <span>{t.play}</span>
            </button>

            {mixedSpeakingError && (
              <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 rounded-xl text-center max-w-md">
                {mixedSpeakingError}
              </div>
            )}

            {mixedIsCorrect === true && mixedRevealed && (
              <div className="practice-feedback w-full max-w-md">
                <div>
                  <span className="feedback-correct text-base font-bold text-emerald-500 block">
                    {t.correctPronunciation}
                  </span>
                  {mixedSpeakingTranscript && (
                    <span className="text-xs text-muted-foreground mt-1 block">
                      {t.heardAs}: &quot;{mixedSpeakingTranscript}&quot;
                    </span>
                  )}
                </div>
                <button className="practice-btn practice-btn-primary" onClick={handleMixedNext}>
                  {t.next}
                </button>
              </div>
            )}

            {mixedIsCorrect === false && (
              <div className="practice-feedback w-full max-w-md flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <span className="feedback-wrong text-base font-bold text-rose-500 block">
                    {isSkipped ? mixedWrongLabel : t.wrongPronunciation}
                  </span>
                  <span className="text-xs font-semibold text-foreground mt-1 block">
                    {targetDisplay}
                  </span>
                  {mixedSpeakingTranscript && (
                    <span className="text-xs text-muted-foreground mt-0.5 block">
                      {t.heardAs}: &quot;{mixedSpeakingTranscript}&quot;
                    </span>
                  )}
                </div>
                <button className="practice-btn practice-btn-primary" onClick={handleMixedNext}>
                  {t.next}
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Mixed — Kelime Bankası (Cümle Kurucu)
    if (q.kind === "wordBank") {
      const wb = q.data;
      return (
        <div className="page-container">
          {mixedHeader}

          <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
            {renderQuestionUnitBadge(wb.item.unitId)}
            <span className="practice-type-badge mb-2">{t.translateToRussian}</span>
            <div className="flashcard-ru flashcard-target text-xl sm:text-2xl font-bold my-2">
              {wb.hint}
            </div>
            <p className="practice-instruction">{t.tapWordsInOrder}</p>
          </div>

          <WordBankDnd
            selectedTokens={mixedWbSelectedTokens}
            bankTokens={mixedWbBankTokens}
            onTokensChange={(selected, bank) => {
              setMixedWbSelectedTokens(selected);
              setMixedWbBankTokens(bank);
            }}
            onPickWord={handleMixedWbPickWord}
            onUnpickWord={handleMixedWbUnpickWord}
            disabled={mixedRevealed}
            emptyPlaceholder={t.tapWordsInOrder}
          />

          {!mixedRevealed && (
            <div className="flex justify-center mb-6">
              <button
                type="button"
                className="practice-btn practice-btn-primary min-w-[180px]"
                onClick={handleMixedWbCheck}
                disabled={mixedWbSelectedTokens.length === 0}
              >
                {t.checkAnswer}
              </button>
            </div>
          )}

          {mixedRevealed && (
            <div className="practice-feedback">
              <div>
                <span className={mixedIsCorrect ? "feedback-correct" : "feedback-wrong"}>
                  {mixedIsCorrect
                    ? t.correct
                    : `${mixedWrongLabel} — ${t.showCorrect}: ${wb.targetSentence}`}
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <span className="feedback-meaning">{wb.targetSentence}</span>
                  <SpeakButton text={wb.targetSentence} size="sm" />
                </div>
              </div>
              <button className="practice-btn practice-btn-primary" onClick={handleMixedNext}>
                {t.next}
              </button>
            </div>
          )}
        </div>
      );
    }
  }

  /* ========================================
     RENDER — Tekil Çoktan Seçmeli
     ======================================== */
  if (exerciseType === "multipleChoice" && mcQuestions.length > 0) {
    const q = mcQuestions[mcIndex];
    const isSentenceBlank = q.variant === "sentenceBlank";
    const ruQuestion = q.direction !== "target-to-ru" || isSentenceBlank;

    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${mcIndex + 1} / ${mcQuestions.length}`,
          t.multipleChoice,
          !mcRevealed ? handleMcSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(mcIndex / mcQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(q.item.unitId)}
          <div className={ruQuestion ? "flashcard-ru" : "flashcard-ru flashcard-target"} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>
              {isSentenceBlank
                ? renderSentenceWithBlank(
                  q.question,
                  mcRevealed,
                  mcSelected === q.correctIndex,
                  q.options[q.correctIndex],
                  mcSelected !== null && mcSelected !== q.correctIndex ? q.options[mcSelected] : undefined
                )
                : q.question}
            </span>
            {ruQuestion && (
              <SpeakButton
                text={
                  isSentenceBlank && mcRevealed
                    ? q.question.replace(/_{2,}/g, q.options[q.correctIndex])
                    : q.question
                }
                size="sm"
              />
            )}
          </div>
          {isSentenceBlank && q.hint && (
            <p className="practice-hint">
              {renderMcHint(q.hint, mcRevealed, mcSelected === q.correctIndex)}
            </p>
          )}
          {!isSentenceBlank && ruQuestion && shouldShowPronunciation(mcRevealed) && <PronunciationText item={q.item} />}
          <p className="practice-instruction">
            {isSentenceBlank ? t.chooseAnswer : ruQuestion ? t.chooseAnswer : t.chooseRussian}
          </p>
        </div>

        <div className="mc-options">
          {q.options.map((opt, idx) => {
            let cls = "mc-option";
            if (mcRevealed) {
              if (idx === q.correctIndex) cls += " mc-option-correct";
              else if (idx === mcSelected) cls += " mc-option-wrong";
            } else if (idx === mcSelected) {
              cls += " mc-option-selected";
            }
            return (
              <button key={idx} className={cls} onClick={() => handleMcSelect(idx)} disabled={mcRevealed}>
                {opt}
              </button>
            );
          })}
        </div>

        {mcRevealed && (
          <div className="practice-feedback">
            <div>
              <span className={mcSelected === q.correctIndex ? "feedback-correct" : "feedback-wrong"}>
                {mcSelected === q.correctIndex ? t.correct : isSkipped ? `${t.skipped} (${t.wrong})` : t.wrong}
              </span>
              <span className="feedback-meaning">
                {" "} — {q.item.ru} {t.meaningEquals} {getMeaning(q.item, translationLang)}
              </span>
              {shouldShowPronunciation(mcRevealed) && (
                <PronunciationText item={q.item} className="pronunciation-inline" />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={handleMcNext}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Boşluk Doldurma
     ======================================== */
  if (exerciseType === "fillBlank" && fbQuestions.length > 0) {
    const q = fbQuestions[fbIndex];
    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${fbIndex + 1} / ${fbQuestions.length}`,
          t.fillBlank,
          !fbRevealed ? handleFbSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(fbIndex / fbQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(q.item.unitId)}
          <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>
              {renderSentenceWithBlank(
                q.sentenceWithBlank,
                fbRevealed,
                fbCorrect,
                q.correctWord,
                fbAnswer,
                fbWarningKind,
                fbGrammarMistake
              )}
            </span>
            <SpeakButton
              text={fbRevealed ? q.sentenceWithBlank.replace(/_{2,}/g, q.correctWord) : q.sentenceWithBlank}
              size="sm"
            />
          </div>
          {shouldShowPronunciation(fbRevealed) && <PronunciationText item={q.item} />}
          {(q.fullTranslation || q.hintSentence) && (
            <p className="practice-hint">
              {renderHighlightedText(q.fullTranslation || q.hintSentence, fbRevealed)}
            </p>
          )}
        </div>

        <div className="practice-input-row">
          <input
            ref={inputRef}
            type="text"
            className={`practice-input${
              fbRevealed && fbWarningKind
                ? " practice-input-warning"
                : fbRevealed && fbGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={fbAnswer}
            onChange={(e) => setFbAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !fbRevealed) handleFbCheck(); }}
            placeholder={t.typeYourAnswer}
            disabled={fbRevealed}
            autoFocus
          />
          {!fbRevealed && (
            <button className="practice-btn practice-btn-primary" onClick={handleFbCheck}>
              {t.check}
            </button>
          )}
        </div>

        {fbRevealed && (
          <div className="practice-feedback">
            <div>
              <span
                className={
                  fbCorrect
                    ? fbWarningKind
                      ? "feedback-warning"
                      : "feedback-correct"
                    : fbGrammarMistake
                      ? "feedback-not-quite"
                      : "feedback-wrong"
                }
              >
                {fbCorrect
                  ? fbWarningKind === "conjugation"
                    ? t.correctWithConjugationWarning
                    : fbWarningKind === "sign"
                      ? t.correctWithSignWarning
                      : t.correct
                  : `${
                      isSkipped
                        ? `${t.skipped} (${t.wrong})`
                        : fbGrammarMistake
                          ? t.notQuite
                          : t.wrong
                    } — ${t.showCorrect}: ${q.correctWord}`}
              </span>
              {fbCorrect && fbWarningKind && (
                <div className="mt-1 text-sm">
                  {renderAnswerWarningDiff(fbAnswer, q.correctWord, fbWarningKind)}
                </div>
              )}
              <span className="feedback-meaning">
                {" "} — {q.item.ru} {t.meaningEquals} {getMeaning(q.item, translationLang)}
              </span>
              {shouldShowPronunciation(fbRevealed) && (
                <PronunciationText item={q.item} className="pronunciation-inline" />
              )}
              {!fbCorrect && fbGrammarMistake && (
                <WordGrammarTableButton
                  item={q.item}
                  userAnswer={fbAnswer}
                  correctAnswer={q.correctWord}
                />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={handleFbNext}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Eşleştirme
     ======================================== */
  if (exerciseType === "matching" && matchData) {
    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${matchedIds.size} / ${matchData.pairs.length}`,
          t.matching,
          !matchRevealed && matchedIds.size < matchData.pairs.length ? handleMatchSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(matchedIds.size / matchData.pairs.length) * 100}%` }} />
        </div>

        <p className="practice-instruction" style={{ textAlign: "center", marginBottom: "0.5rem" }}>{t.matchPairs}</p>
        <p className="text-xs text-muted-foreground text-center mb-5">{t.matchingLimitInfo}</p>

        <div className="match-grid">
          {/* Sol sütun — Rusça */}
          <div className="match-column">
            {matchData.pairs.map((pair) => {
              const matched = matchedIds.has(pair.id);
              let cls = "match-item";
              if (matched) cls += " match-item-matched";
              else if (matchSelectedLeft === pair.id) cls += matchWrong ? " match-item-wrong" : " match-item-selected";
              return (
                <button key={pair.id} className={cls} onClick={() => handleMatchLeft(pair.id)} disabled={matched || matchRevealed}>
                  {pair.ru}
                </button>
              );
            })}
          </div>

          {/* Sağ sütun — Çeviri (karışık) */}
          <div className="match-column">
            {matchShuffledRight.map((item) => {
              const matched = matchedIds.has(item.id);
              let cls = "match-item";
              if (matched) cls += " match-item-matched";
              else if (matchSelectedRight === item.id) cls += matchWrong ? " match-item-wrong" : " match-item-selected";
              return (
                <button key={`r-${item.id}`} className={cls} onClick={() => handleMatchRight(item.id)} disabled={matched || matchRevealed}>
                  {item.translation}
                </button>
              );
            })}
          </div>
        </div>

        {matchRevealed && (
          <div className="practice-feedback" style={{ marginTop: "1.5rem" }}>
            <div>
              <span className="feedback-wrong">
                {`${t.skipped} (${t.wrong})`}
              </span>
              <div className="text-xs text-muted-foreground mt-1.5 space-y-0.5">
                {matchData.pairs.map((pair) => (
                  <div key={pair.id}>
                    {pair.ru} {t.meaningEquals} {pair.translation}
                  </div>
                ))}
              </div>
            </div>
            <button
              className="practice-btn practice-btn-primary"
              onClick={() => {
                setIsSkipped(false);
                setMatchRevealed(false);
                setPhase("result");
              }}
            >
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Dinleme
     ======================================== */
  if (exerciseType === "listening" && listenQuestions.length > 0) {
    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${listenIndex + 1} / ${listenQuestions.length}`,
          t.listening,
          !listenRevealed ? handleListenSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(listenIndex / listenQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(listenQuestions[listenIndex].item.unitId)}
          <div className="listen-btns">
            <button className="listen-play-btn" onClick={handleListenPlay}>
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} width={28} height={28}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6.5 8.5l5-4v15l-5-4H4a1 1 0 01-1-1v-5a1 1 0 011-1h2.5z" />
              </svg>
              {t.play}
            </button>
            <button className="listen-replay-btn" onClick={handleListenPlay}>
              {t.replay}
            </button>
          </div>
          <p className="practice-instruction">{t.listenAndType}</p>
        </div>

        <div className="practice-input-row">
          <input
            ref={inputRef}
            type="text"
            className={`practice-input${
              listenRevealed && listenWarningKind
                ? " practice-input-warning"
                : listenRevealed && listenGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={listenAnswer}
            onChange={(e) => setListenAnswer(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !listenRevealed) handleListenCheck(); }}
            placeholder={t.typeYourAnswer}
            disabled={listenRevealed}
            autoFocus
          />
          {!listenRevealed && (
            <button className="practice-btn practice-btn-primary" onClick={handleListenCheck}>
              {t.check}
            </button>
          )}
        </div>

        {listenRevealed && (
          <div className="practice-feedback">
            <div>
              <span
                className={
                  listenCorrect
                    ? listenWarningKind
                      ? "feedback-warning"
                      : "feedback-correct"
                    : listenGrammarMistake
                      ? "feedback-not-quite"
                      : "feedback-wrong"
                }
              >
                {listenCorrect
                  ? listenWarningKind === "conjugation"
                    ? t.correctWithConjugationWarning
                    : listenWarningKind === "sign"
                      ? t.correctWithSignWarning
                      : t.correct
                  : `${
                      isSkipped
                        ? `${t.skipped} (${t.wrong})`
                        : listenGrammarMistake
                          ? t.notQuite
                          : t.wrong
                    } — ${t.showCorrect}: ${listenQuestions[listenIndex].correctWord}`}
              </span>
              {listenCorrect && listenWarningKind && (
                <div className="mt-1 text-sm">
                  {renderAnswerWarningDiff(listenAnswer, listenQuestions[listenIndex].correctWord, listenWarningKind)}
                </div>
              )}
              <span className="feedback-meaning">
                {" "} — {listenQuestions[listenIndex].item.ru} {t.meaningEquals} {getMeaning(listenQuestions[listenIndex].item, translationLang)}
              </span>
              {shouldShowPronunciation(listenRevealed) && (
                <PronunciationText item={listenQuestions[listenIndex].item} className="pronunciation-inline" />
              )}
              {!listenCorrect && listenGrammarMistake && (
                <WordGrammarTableButton
                  item={listenQuestions[listenIndex].item}
                  userAnswer={listenAnswer}
                  correctAnswer={listenQuestions[listenIndex].correctWord}
                />
              )}
            </div>
            <button className="practice-btn practice-btn-primary" onClick={handleListenNext}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Konuşma (Speaking)
     ======================================== */
  if (exerciseType === "speaking" && speakingQuestions.length > 0) {
    const q = speakingQuestions[speakingIndex];
    const isNumber = q.item.numberValue !== undefined && q.item.numberValue !== null;
    const targetDisplay = isNumber ? `${q.item.numberValue} (${q.targetText})` : q.targetText;

    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${speakingIndex + 1} / ${speakingQuestions.length}`,
          t.speaking,
          !speakingRevealed ? handleSpeakingSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(speakingIndex / speakingQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(q.item.unitId)}
          <div className="flashcard-ru" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
            <span>{targetDisplay}</span>
            <SpeakButton text={q.targetText} size="sm" />
          </div>
          <p className="practice-hint">{q.translation}</p>
          {shouldShowPronunciation(speakingRevealed || speakingCorrect !== null) && (
            <PronunciationText item={q.item} />
          )}
        </div>

        <div className="flex flex-col items-center justify-center gap-4 my-6">
          <button
            type="button"
            onClick={handleSpeakingMicToggle}
            disabled={speakingRevealed}
            className={`px-6 py-3.5 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all cursor-pointer shadow-md ${speakingListening
              ? "bg-rose-600 text-white animate-pulse ring-4 ring-rose-500/30 hover:bg-rose-700"
              : speakingRevealed && speakingCorrect === true
                ? "bg-emerald-600 text-white cursor-default"
                : speakingRevealed
                  ? "bg-secondary text-muted-foreground opacity-60 cursor-not-allowed"
                  : "bg-accent text-white hover:opacity-95 ring-2 ring-accent/30"
              }`}
          >
            <Mic className={`w-5 h-5 ${speakingListening ? "animate-bounce" : ""}`} />
            <span>
              {speakingListening
                ? t.listeningState
                : speakingCorrect === false
                  ? t.tryAgain
                  : t.startSpeaking}
            </span>
          </button>

          <button
            type="button"
            onClick={() => speak(q.targetText)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-secondary text-foreground hover:bg-secondary/80 transition-colors cursor-pointer border border-border"
          >
            <Volume2 className="w-4 h-4 text-accent" />
            <span>{t.play}</span>
          </button>

          {speakingError && (
            <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 px-3.5 py-2 rounded-xl text-center max-w-md">
              {speakingError}
            </div>
          )}

          {speakingCorrect === true && (
            <div className="practice-feedback w-full max-w-md">
              <div>
                <span className="feedback-correct text-base font-bold text-emerald-500 block">
                  {t.correctPronunciation}
                </span>
                {speakingTranscript && (
                  <span className="text-xs text-muted-foreground mt-1 block">
                    {t.heardAs}: &quot;{speakingTranscript}&quot;
                  </span>
                )}
              </div>
              <button className="practice-btn practice-btn-primary" onClick={handleSpeakingNext}>
                {t.next}
              </button>
            </div>
          )}

          {speakingCorrect === false && (
            <div className="practice-feedback w-full max-w-md flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <span className="feedback-wrong text-base font-bold text-rose-500 block">
                  {isSkipped ? `${t.skipped} (${t.wrong})` : t.wrongPronunciation}
                </span>
                <span className="text-xs font-semibold text-foreground mt-1 block">
                  {targetDisplay}
                </span>
                {speakingTranscript && (
                  <span className="text-xs text-muted-foreground mt-0.5 block">
                    {t.heardAs}: &quot;{speakingTranscript}&quot;
                  </span>
                )}
              </div>
              <button className="practice-btn practice-btn-primary" onClick={handleSpeakingNext}>
                {t.next}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Kelime Bankası (Word Bank)
     ======================================== */
  if (exerciseType === "wordBank" && wbQuestions.length > 0) {
    const q = wbQuestions[wbIndex];

    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${wbIndex + 1} / ${wbQuestions.length}`,
          t.sentenceBuilder,
          !wbRevealed ? handleWbSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(wbIndex / wbQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(q.item.unitId)}
          <span className="practice-type-badge mb-2">{t.translateToRussian}</span>
          <div className="flashcard-ru flashcard-target text-xl sm:text-2xl font-bold my-2">
            {q.hint}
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
          disabled={wbRevealed}
          emptyPlaceholder={t.tapWordsInOrder}
        />

        {!wbRevealed && (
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

        {wbRevealed && (
          <div className="practice-feedback">
            <div>
              <span className={wbIsCorrect ? "feedback-correct" : "feedback-wrong"}>
                {wbIsCorrect
                  ? t.correct
                  : `${isSkipped ? `${t.skipped} (${t.wrong})` : t.wrong} — ${t.showCorrect}: ${q.targetSentence}`}
              </span>
              <div className="flex items-center gap-2 mt-1">
                <span className="feedback-meaning">{q.targetSentence}</span>
                <SpeakButton text={q.targetSentence} size="sm" />
              </div>
            </div>
            <button className="practice-btn practice-btn-primary" onClick={handleWbNext}>
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  /* ========================================
     RENDER — Tekil Dikte (Dictation)
     ======================================== */
  if (exerciseType === "dictation" && dictQuestions.length > 0) {
    const q = dictQuestions[dictIndex];

    return (
      <div className="page-container">
        {unitFilterSelector}
        {renderProgressRow(
          `${dictIndex + 1} / ${dictQuestions.length}`,
          t.dictation,
          !dictRevealed ? handleDictSkip : undefined
        )}
        <div className="review-progress-bar">
          <div className="review-progress-fill" style={{ width: `${(dictIndex / dictQuestions.length) * 100}%` }} />
        </div>

        <div className="flashcard" style={{ paddingTop: "3.25rem" }}>
          {renderQuestionUnitBadge(q.item.unitId)}
          <div className="listen-btns flex-wrap">
            <button type="button" className="listen-play-btn" onClick={handleDictPlay}>
              <Volume2 className="w-6 h-6 shrink-0" />
              <span>{t.play}</span>
            </button>
            <button
              type="button"
              className="listen-replay-btn inline-flex items-center gap-1.5"
              onClick={handleDictPlaySlow}
            >
              <Volume1 className="w-4 h-4 shrink-0" />
              <span>{t.playSlow}</span>
            </button>
          </div>
          <p className="practice-instruction">
            {t.dictationWordCount.replace("{count}", String(q.wordCount))}
          </p>
        </div>

        <div className="flex flex-col gap-3 mb-4">
          <textarea
            ref={dictTextareaRef}
            rows={3}
            className={`practice-input w-full min-h-[5.5rem] sm:min-h-[6rem] resize-y leading-relaxed${
              dictRevealed && dictResult?.warningKind === "sign"
                ? " practice-input-warning"
                : dictRevealed && dictResult?.isGrammarMistake
                  ? " practice-input-not-quite"
                  : ""
            }`}
            value={dictAnswer}
            onChange={(e) => setDictAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !dictRevealed) {
                e.preventDefault();
                if (dictAnswer.trim()) handleDictCheck();
              }
            }}
            placeholder={t.typeTheSentence}
            disabled={dictRevealed}
            autoFocus
          />
          {!dictRevealed && (
            <div className="flex justify-end">
              <button
                type="button"
                className="practice-btn practice-btn-primary w-full sm:w-auto min-w-[140px] disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleDictCheck}
                disabled={!dictAnswer.trim()}
              >
                {t.check}
              </button>
            </div>
          )}
        </div>

        {dictRevealed && dictResult && (
          <div className="practice-feedback items-start">
            <div className="flex-1 min-w-0 space-y-1.5">
              {/* 1. Tam Doğru */}
              {dictResult.isCorrect && !dictResult.warningKind && (
                <>
                  <div className="feedback-correct">
                    {t.correct} — {t.dictationCorrect}
                  </div>
                  <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                    {q.targetSentence}
                  </div>
                </>
              )}

              {/* 2. ь/ъ Uyarılı Doğru */}
              {dictResult.isCorrect && dictResult.warningKind === "sign" && (
                <>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="feedback-correct">{t.correct}</span>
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
                  <div className="feedback-not-quite">
                    {t.notQuite} — {t.showCorrect}: {q.targetSentence}
                  </div>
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
                    {isSkipped ? `${t.skipped} (${t.wrong})` : t.wrong}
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
                  {!isSkipped && dictAnswer.trim() && (
                    <div className="text-sm text-rose-500 dark:text-rose-400">
                      {t.grammarYourAnswer}: {dictAnswer.trim()}
                    </div>
                  )}
                </>
              )}

              {/* Çeviri ve (cevaptan sonra) telaffuz */}
              {q.translation && (
                <div className="feedback-meaning">{q.translation}</div>
              )}
              {shouldShowPronunciation(dictRevealed) && (
                <PronunciationText item={q.item} className="pronunciation-inline" />
              )}

              {/* Not Quite durumunda yanlış çekimli kelimeler için Gramer Tablosu butonları */}
              {!dictResult.isCorrect &&
                dictResult.isGrammarMistake &&
                dictResult.grammarPairs.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {dictResult.grammarPairs.map((gp) => (
                      <WordGrammarTableButton
                        key={`dict-gt-${gp.index}-${gp.targetWord}`}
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
              onClick={handleDictNext}
            >
              {t.next}
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
}
