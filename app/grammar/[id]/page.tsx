/**
 * Gramer notu detay sayfası — app/grammar/[id]/page.tsx
 * İçeriği (metin, tablo, örnekler) sırayla render eder.
 * Örneklerde seslendirme butonu (SpeakButton) yer alır.
 * Sayfa açıldığında markViewed(noteId) çalışır.
 * Mini alıştırmalar pop-up (modal) içinde çözülür, 6/8 barajı geçildiğinde markCompleted(noteId) çağrılır.
 */

"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getGrammarNote } from "@/lib/grammar";
import { markViewed, markCompleted, getGrammarProgress } from "@/lib/grammar-progress";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { SpeakButton } from "@/components/SpeakButton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { GrammarProgress, MiniExercise } from "@/types";

/** Fisher-Yates karistirma algoritmasi */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Sorulari ve her sorunun seceneklerini karistirir, dogru indeksi esler */
function prepareShuffledExercises(exercises: MiniExercise[]): MiniExercise[] {
  // 1. Sorularin sirasini karistir
  const shuffledQuestions = shuffleArray(exercises);

  // 2. Her sorunun seceneklerini karistir ve correctIndex'i guncelle
  return shuffledQuestions.map((ex) => {
    const optionsTr = ex.optionsTr || ex.options || [];
    const optionsEn = ex.optionsEn || ex.options || [];
    const legacyOptions = ex.options || [];

    const optionCount = Math.max(optionsTr.length, optionsEn.length, legacyOptions.length);
    if (optionCount <= 1) return ex;

    const indices = Array.from({ length: optionCount }, (_, i) => i);
    const shuffledIndices = shuffleArray(indices);

    const newOptionsTr = shuffledIndices.map((i) => optionsTr[i] ?? "");
    const newOptionsEn = shuffledIndices.map((i) => optionsEn[i] ?? "");
    const newLegacyOptions = legacyOptions.length > 0 ? shuffledIndices.map((i) => legacyOptions[i] ?? "") : undefined;

    const newCorrectIndex = shuffledIndices.indexOf(ex.correctIndex);

    return {
      ...ex,
      optionsTr: newOptionsTr,
      optionsEn: newOptionsEn,
      options: newLegacyOptions,
      correctIndex: newCorrectIndex !== -1 ? newCorrectIndex : 0,
    };
  });
}

/**
 * Tablo sütun başlıklarının yalnızca Türkçe çeviriye ait olup olmadığını kontrol eder.
 */
function isTurkishOnlyColumn(headerTr: string, headerEn: string): boolean {
  const hTr = headerTr.trim().toLocaleLowerCase("tr-TR");
  const hEn = headerEn.trim().toLowerCase();
  return (
    hTr === "türkçe" ||
    hTr.startsWith("türkçe ") ||
    hEn === "turkish" ||
    hEn.startsWith("turkish ")
  );
}

/**
 * Tablo sütun başlıklarının yalnızca İngilizce çeviriye ait olup olmadığını kontrol eder.
 */
function isEnglishOnlyColumn(headerTr: string, headerEn: string): boolean {
  const hTr = headerTr.trim().toLocaleLowerCase("tr-TR");
  const hEn = headerEn.trim().toLowerCase();
  return (
    hTr === "ingilizce" ||
    hTr.startsWith("ingilizce ") ||
    hEn === "english" ||
    hEn.startsWith("english ")
  );
}

/**
 * Tekil "Anlam / Meaning" sütununu tespit eder; böylece hücre değeri translationLang'e göre gösterilir.
 */
function isMeaningColumn(headerTr: string, headerEn: string): boolean {
  const hTr = headerTr.trim().toLocaleLowerCase("tr-TR");
  const hEn = headerEn.trim().toLowerCase();
  return (
    hTr === "anlam" ||
    hTr === "anlamı" ||
    hEn === "meaning" ||
    hEn === "translation"
  );
}

export default function GrammarDetailPage() {
  const params = useParams<{ id: string }>();
  const note = getGrammarNote(params.id);
  const { uiLang, translationLang } = useLang();
  const t = getMessages(uiLang);

  const [progress, setProgress] = useState<GrammarProgress | null>(null);

  // Mini alıştırma durumları ve modal kontrolü
  const [isExerciseOpen, setIsExerciseOpen] = useState<boolean>(false);
  const [activeExercises, setActiveExercises] = useState<MiniExercise[]>([]);
  const [exerciseIndex, setExerciseIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState<boolean>(false);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [exerciseFinished, setExerciseFinished] = useState<boolean>(false);

  // Sayfa açıldığında görüntülendi olarak işaretle ve sorulari karistir
  useEffect(() => {
    if (!note) return;
    markViewed(note.id).then(() => {
      getGrammarProgress(note.id).then((p) => {
        if (p) setProgress(p);
      });
    });

    if (note.miniExercises && note.miniExercises.length > 0) {
      setActiveExercises(prepareShuffledExercises(note.miniExercises));
    } else {
      setActiveExercises([]);
    }
    setExerciseIndex(0);
    setSelectedOption(null);
    setHasAnswered(false);
    setCorrectCount(0);
    setExerciseFinished(false);
  }, [note]);

  if (!note) {
    return (
      <div className="page-container">
        <Link href="/grammar" className="back-link">
          <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t.backToGrammar}
        </Link>
        <div className="empty-state">
          <p className="empty-state-text">{t.grammarNotFound}</p>
        </div>
      </div>
    );
  }

  const title = uiLang === "tr" ? note.titleTr : note.titleEn;
  const exercises = activeExercises.length > 0 ? activeExercises : (note.miniExercises || []);
  const currentEx = exercises[exerciseIndex];

  // Seçenek tıklama
  const handleSelectOption = (idx: number) => {
    if (hasAnswered) return;
    setSelectedOption(idx);
    setHasAnswered(true);

    const isCorrect = idx === currentEx.correctIndex;
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
    }
  };

  // Sonraki soruya geç veya bitir
  const handleNextQuestion = async () => {
    if (exerciseIndex + 1 < exercises.length) {
      setExerciseIndex((prev) => prev + 1);
      setSelectedOption(null);
      setHasAnswered(false);
    } else {
      // Tüm sorular bitti
      setExerciseFinished(true);
      if (correctCount >= 6) {
        await markCompleted(note.id);
        const updated = await getGrammarProgress(note.id);
        if (updated) setProgress(updated);
      }
    }
  };

  // Alıştırmayı sıfırla ve yeniden karistir
  const handleRestartExercise = () => {
    if (note?.miniExercises && note.miniExercises.length > 0) {
      setActiveExercises(prepareShuffledExercises(note.miniExercises));
    }
    setExerciseIndex(0);
    setSelectedOption(null);
    setHasAnswered(false);
    setCorrectCount(0);
    setExerciseFinished(false);
  };

  const handleOpenExerciseModal = () => {
    setIsExerciseOpen(true);
  };

  return (
    <div className="page-container">
      {/* Geri dön butonu */}
      <Link href="/grammar" className="back-link">
        <svg className="back-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t.backToGrammar}
      </Link>

      {/* Başlık ve durum */}
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.5rem" }}>
          <span className="unit-card-level">{note.level}</span>
          {progress?.completed && (
            <span className="unit-status-badge unit-status-completed">
              {t.grammarCompleted}
            </span>
          )}
        </div>
        <h1 className="page-title">{title}</h1>
      </div>

      {/* Bölümleri sırayla render et */}
      <div className="grammar-sections">
        {note.sections.map((sec, secIdx) => {
          if (sec.type === "text") {
            const body = uiLang === "tr" ? sec.bodyTr : sec.bodyEn;
            return (
              <section key={secIdx} className="grammar-section">
                <div className="grammar-text-block">{body}</div>
              </section>
            );
          }

          if (sec.type === "table") {
            const rawHeaders = uiLang === "tr" ? sec.headersTr : sec.headersEn;
            const visibleColumnIndices = rawHeaders
              .map((_, idx) => idx)
              .filter((idx) => {
                const hTr = sec.headersTr[idx] ?? "";
                const hEn = sec.headersEn[idx] ?? "";
                if (translationLang === "en" && isTurkishOnlyColumn(hTr, hEn)) {
                  return false;
                }
                if (translationLang === "tr" && isEnglishOnlyColumn(hTr, hEn)) {
                  return false;
                }
                return true;
              });

            return (
              <section key={secIdx} className="grammar-section">
                <div className="grammar-table-container">
                  <table className="grammar-table">
                    <thead>
                      <tr>
                        {visibleColumnIndices.map((colIdx) => (
                          <th key={colIdx}>{rawHeaders[colIdx]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sec.rows.map((row, rIdx) => {
                        const uiCells = uiLang === "tr" ? row.cellsTr : row.cellsEn;
                        const transCells =
                          translationLang === "tr" ? row.cellsTr : row.cellsEn;
                        return (
                          <tr key={rIdx}>
                            {visibleColumnIndices.map((colIdx) => {
                              const hTr = sec.headersTr[colIdx] ?? "";
                              const hEn = sec.headersEn[colIdx] ?? "";
                              const cellValue =
                                isMeaningColumn(hTr, hEn) &&
                                transCells[colIdx] !== undefined
                                  ? transCells[colIdx]
                                  : uiCells[colIdx];
                              return <td key={colIdx}>{cellValue}</td>;
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          }

          if (sec.type === "examples") {
            return (
              <section key={secIdx} className="grammar-section">
                <h3
                  style={{
                    fontSize: "1.1rem",
                    fontWeight: 700,
                    marginBottom: "0.75rem",
                    color: "var(--text-primary)",
                  }}
                >
                  {t.examples}
                </h3>
                <div className="grammar-examples-grid">
                  {sec.items.map((item, itemIdx) => {
                    const translation = translationLang === "tr" ? item.tr : item.en;
                    const noteText = uiLang === "tr" ? item.noteTr : item.noteEn;
                    return (
                      <div key={itemIdx} className="grammar-example-card">
                        <div className="grammar-example-top">
                          <span className="grammar-example-ru">{item.ru}</span>
                          <SpeakButton text={item.ru} size="sm" />
                        </div>
                        <div className="grammar-example-tr">{translation}</div>
                        {noteText && (
                          <div className="grammar-example-note">{noteText}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          }

          return null;
        })}
      </div>

      {/* Sayfanın En Altındaki Büyük ve Şık Alıştırmayı Başlat Butonu */}
      {exercises.length > 0 && (
        <div style={{ marginTop: "3rem", textAlign: "center" }}>
          <button
            type="button"
            onClick={handleOpenExerciseModal}
            className="practice-btn practice-btn-primary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.75rem",
              fontSize: "1.1rem",
              fontWeight: 700,
              padding: "1rem 2.5rem",
              borderRadius: "1rem",
              boxShadow: "0 8px 24px rgba(59, 130, 246, 0.25)",
              cursor: "pointer",
              transition: "all 0.2s ease",
            }}
          >
            <svg
              style={{ width: "22px", height: "22px" }}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={2.2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>{t.startExercise}</span>
            {progress?.completed && (
              <span
                className="unit-status-badge unit-status-completed"
                style={{ fontSize: "0.75rem", padding: "0.2rem 0.6rem", marginLeft: "0.5rem" }}
              >
                {t.grammarCompleted}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Mini Alıştırma Pop-Up (Modal) */}
      <Dialog open={isExerciseOpen} onOpenChange={setIsExerciseOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingRight: "1.5rem" }}>
              <DialogTitle>{t.miniExercise}</DialogTitle>
              {!exerciseFinished && exercises.length > 0 && (
                <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)", fontWeight: 600 }}>
                  {exerciseIndex + 1} / {exercises.length}
                </span>
              )}
            </div>
            <DialogDescription className="sr-only">
              {title} - {t.miniExercise}
            </DialogDescription>
          </DialogHeader>

          {exercises.length > 0 && (
            !exerciseFinished ? (
              <div>
                <div className="grammar-exercise-question" style={{ marginTop: "0.5rem" }}>
                  {uiLang === "en"
                    ? (currentEx.questionEn || currentEx.question)
                    : (currentEx.questionTr || currentEx.question)}
                </div>

                <div className="grammar-options-grid">
                  {(uiLang === "en"
                    ? (currentEx.optionsEn || currentEx.options)
                    : (currentEx.optionsTr || currentEx.options)
                  ).map((opt, optIdx) => {
                    let optCls = "grammar-option-btn";
                    if (hasAnswered) {
                      if (optIdx === currentEx.correctIndex) {
                        optCls += " grammar-option-correct";
                      } else if (optIdx === selectedOption) {
                        optCls += " grammar-option-wrong";
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={optCls}
                        disabled={hasAnswered}
                        onClick={() => handleSelectOption(optIdx)}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {/* Geri bildirim ve sonraki buton */}
                {hasAnswered && (
                  <div style={{ marginTop: "1rem" }}>
                    <div
                      className={`grammar-feedback-box ${
                        selectedOption === currentEx.correctIndex
                          ? "grammar-feedback-correct"
                          : "grammar-feedback-wrong"
                      }`}
                    >
                      <strong>
                        {selectedOption === currentEx.correctIndex
                          ? t.correct
                          : t.wrong}
                        :{" "}
                      </strong>
                      {uiLang === "tr"
                        ? currentEx.explanationTr
                        : currentEx.explanationEn}
                    </div>

                    <div style={{ textAlign: "right", marginTop: "1rem" }}>
                      <button
                        type="button"
                        className="practice-btn practice-btn-primary"
                        onClick={handleNextQuestion}
                      >
                        {exerciseIndex + 1 < exercises.length ? t.next : t.check}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Sonuç Ekranı */
              <div style={{ textAlign: "center", padding: "1.5rem 0" }}>
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 800,
                    color: "var(--text-primary)",
                    marginBottom: "0.5rem",
                  }}
                >
                  {t.result}
                </div>
                <p
                  style={{
                    fontSize: "1.1rem",
                    color: "var(--text-secondary)",
                    marginBottom: "1rem",
                  }}
                >
                  {t.correctAnswers}: {correctCount} / {exercises.length} ({exercises.length > 0 ? Math.round((correctCount / exercises.length) * 100) : 0}%)
                </p>

                {correctCount >= 6 ? (
                  <div style={{ marginBottom: "1.5rem" }}>
                    <div style={{ fontSize: "1.15rem", fontWeight: 700, color: "var(--success, #16a34a)", marginBottom: "0.75rem" }}>
                      {t.congratulationsPassed}
                    </div>
                    <span className="unit-status-badge unit-status-completed" style={{ fontSize: "0.9rem", padding: "0.4rem 1rem" }}>
                      {t.lessonComplete}
                    </span>
                  </div>
                ) : (
                  <div style={{ marginBottom: "1.5rem" }}>
                    <div style={{ fontSize: "1.15rem", fontWeight: 700, color: "var(--danger, #dc2626)", marginBottom: "0.75rem" }}>
                      {t.failedTryAgain}
                    </div>
                    <button
                      type="button"
                      className="practice-btn practice-btn-secondary"
                      onClick={handleRestartExercise}
                    >
                      {t.tryAgain}
                    </button>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", marginTop: "1rem" }}>
                  <button
                    type="button"
                    className="practice-btn practice-btn-secondary"
                    onClick={() => setIsExerciseOpen(false)}
                  >
                    {t.close}
                  </button>
                  <Link href="/grammar" className="practice-btn practice-btn-primary">
                    {t.backToGrammar}
                  </Link>
                </div>
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
