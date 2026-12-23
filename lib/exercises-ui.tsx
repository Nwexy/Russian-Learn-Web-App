/**
 * Alıştırma ve test ekranları için UI yardımcı fonksiyonları.
 *
 * Faz 4.6: Telaffuz sızıntısını engelleme mantığı.
 * - Soru henüz cevaplanmadıysa telaffuz GÖSTERİLMEZ.
 * - Kullanıcı cevap verdikten sonra (doğru veya yanlış fark etmez) telaffuz gösterilir.
 */

/** Alıştırma durumunu temsil eden arayüz */
export interface ExerciseUiState {
  revealed?: boolean;
  isAnswered?: boolean;
  answered?: boolean;
}

/**
 * Alıştırma veya test sırasında telaffuzun gösterilip gösterilmeyeceğini belirler.
 *
 * @param state - boolean veya { revealed?: boolean, isAnswered?: boolean, answered?: boolean }
 * @returns Cevap verilmişse true, henüz cevaplanmadıysa false
 */
export function shouldShowPronunciation(
  state: ExerciseUiState | boolean | undefined | null
): boolean {
  if (state === null || state === undefined) return false;
  if (typeof state === "boolean") return state;
  if (state.revealed !== undefined) return Boolean(state.revealed);
  if (state.isAnswered !== undefined) return Boolean(state.isAnswered);
  if (state.answered !== undefined) return Boolean(state.answered);
  return false;
}

import React from "react";
import type { AnswerWarningKind } from "@/lib/exercises";

export type HighlightStatus = boolean | "correct" | "wrong" | "neutral";

/**
 * "{kelime}" kalıplarını duruma göre renklendirir:
 * - neutral / false: Normal metin rengi (text-muted-foreground / cümlenin kalanıyla uyumlu)
 * - correct / true: Yeşil renk (text-emerald-500 font-bold underline)
 * - wrong: Kırmızı renk (text-rose-500 font-bold underline)
 *
 * Örn: "store opens at {nine}"
 */
export function renderHighlightedText(
  text?: string | null,
  status: HighlightStatus = true
): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(\{.*?\})/g);
  return parts.map((part, i) => {
    if (part.startsWith("{") && part.endsWith("}")) {
      if (status === "wrong") {
        return (
          <span
            key={i}
            className="text-rose-500 dark:text-rose-400 font-bold underline decoration-2 underline-offset-4"
          >
            {part}
          </span>
        );
      }
      if (status === true || status === "correct") {
        return (
          <span
            key={i}
            className="text-emerald-500 dark:text-emerald-400 font-bold underline decoration-2 underline-offset-4"
          >
            {part}
          </span>
        );
      }
      // Nötr durum (cevap verilmeden önce): gri/muted metin rengi
      return (
        <span key={i} className="text-muted-foreground font-semibold">
          {part}
        </span>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/**
 * Faz 12.5: Çoktan seçmeli (sentenceBlank) ipucunu kullanıcı cevap durumuna göre render eder:
 * - Henüz cevap verilmediyse (!isAnswered): nötr (gri/muted)
 * - Cevap verildi ve doğruysa (isAnswered && isCorrect): yeşil
 * - Cevap verildi ve yanlışsa (isAnswered && !isCorrect): kırmızı
 */
export function renderMcHint(
  hint?: string | null,
  isAnswered: boolean = false,
  isCorrect?: boolean | null
): React.ReactNode {
  if (!hint) return null;
  if (!isAnswered) {
    return renderHighlightedText(hint, "neutral");
  }
  return renderHighlightedText(hint, isCorrect ? "correct" : "wrong");
}

/**
 * Ь/ь veya Ъ/ъ işareti unutulduğunda / karıştırıldığında:
 * - Kullanıcının yazdığı kelimeyi turuncu renkte gösterir (fazla/yanlış işaret varsa üstü çizili vurgular).
 * - Yanında doğru kelimeyi gösterir: doğru yazılan harfler yeşil, eksik/yanlış ь/ъ harfi turuncu vurgulu görünür.
 *
 * Örn: "работат" -> "работат" (turuncu) → "работат" (yeşil) + "ь" (turuncu vurgulu)
 */
export function renderSignDiff(
  userAnswer: string,
  correctWord: string
): React.ReactNode {
  const u = (userAnswer || "").trim();
  const c = (correctWord || "").trim();
  if (!c) return null;

  const isSign = (ch: string) => /[ьъ]/i.test(ch);
  const sameChar = (a: string, b: string) =>
    a.toLowerCase().replace("ё", "е") === b.toLowerCase().replace("ё", "е");

  const userChars: Array<{ ch: string; wrongSign: boolean }> = [];
  const correctChars: Array<{ ch: string; missingOrWrongSign: boolean }> = [];

  let i = 0;
  let j = 0;
  while (i < u.length || j < c.length) {
    if (i < u.length && j < c.length && sameChar(u[i], c[j])) {
      userChars.push({ ch: u[i], wrongSign: false });
      correctChars.push({ ch: c[j], missingOrWrongSign: false });
      i++;
      j++;
    } else if (i < u.length && j < c.length && isSign(u[i]) && isSign(c[j])) {
      userChars.push({ ch: u[i], wrongSign: true });
      correctChars.push({ ch: c[j], missingOrWrongSign: true });
      i++;
      j++;
    } else if (j < c.length && isSign(c[j])) {
      correctChars.push({ ch: c[j], missingOrWrongSign: true });
      j++;
    } else if (i < u.length && isSign(u[i])) {
      userChars.push({ ch: u[i], wrongSign: true });
      i++;
    } else if (i < u.length && u[i] === " ") {
      userChars.push({ ch: u[i], wrongSign: false });
      i++;
    } else if (j < c.length && c[j] === " ") {
      correctChars.push({ ch: c[j], missingOrWrongSign: false });
      j++;
    } else {
      if (i < u.length) {
        userChars.push({ ch: u[i], wrongSign: false });
        i++;
      }
      if (j < c.length) {
        correctChars.push({ ch: c[j], missingOrWrongSign: false });
        j++;
      }
    }
  }

  return (
    <span className="inline-flex items-baseline flex-wrap gap-1.5">
      {userChars.length > 0 && (
        <span className="text-amber-500 dark:text-amber-400 font-semibold">
          {userChars.map((item, idx) =>
            item.wrongSign ? (
              <span
                key={`u-${idx}`}
                className="underline decoration-2 underline-offset-2 bg-amber-500/20 rounded px-0.5 line-through"
              >
                {item.ch}
              </span>
            ) : (
              <React.Fragment key={`u-${idx}`}>{item.ch}</React.Fragment>
            )
          )}
        </span>
      )}
      <span className="text-muted-foreground font-normal">→</span>
      <span className="font-bold">
        {correctChars.map((item, idx) =>
          item.missingOrWrongSign ? (
            <span
              key={`c-${idx}`}
              className="text-amber-500 dark:text-amber-400 bg-amber-500/20 underline decoration-2 underline-offset-4 rounded px-0.5 font-extrabold"
            >
              {item.ch}
            </span>
          ) : (
            <span key={`c-${idx}`} className="text-emerald-500 dark:text-emerald-400">
              {item.ch}
            </span>
          )
        )}
      </span>
    </span>
  );
}

/**
 * Kişi zamiri fiil çekimi unutulduğunda (örn. "я работаю" yerine "я работать" veya "слушает" yerine "слушать"):
 * - Kullanıcının yazdığı kelimeyi/ifadeyi turuncu renkte gösterir (mastar eki üstü çizili vurgulu).
 * - Yanında doğru çekimli yazımı gösterir: ortak kök yeşil, kişi zamirine göre çekimlenen ek turuncu vurgulu görünür.
 */
export function renderConjugationDiff(
  userAnswer: string,
  correctWord: string
): React.ReactNode {
  const uTrim = (userAnswer || "").trim().replace(/\s+/g, " ");
  const cTrim = (correctWord || "").trim().replace(/\s+/g, " ");
  if (!cTrim) return null;

  const sameChar = (a: string, b: string) =>
    a.toLowerCase().replace("ё", "е") === b.toLowerCase().replace("ё", "е");

  const normWord = (w: string) => w.toLowerCase().replace(/ё/g, "е");

  const getCommonPrefixLen = (a: string, b: string): number => {
    const minLen = Math.min(a.length, b.length);
    let idx = 0;
    while (idx < minLen && sameChar(a[idx], b[idx])) {
      idx++;
    }
    return idx;
  };

  const uWords = uTrim ? uTrim.split(" ") : [];
  const cWords = cTrim.split(" ");

  if (uWords.length === cWords.length && uWords.length > 0) {
    return (
      <span className="inline-flex items-baseline flex-wrap gap-1.5">
        <span className="text-amber-500 dark:text-amber-400 font-semibold">
          {uWords.map((uw, idx) => {
            const cw = cWords[idx];
            const sep = idx > 0 ? " " : "";
            if (normWord(uw) === normWord(cw)) {
              return (
                <React.Fragment key={`cu-${idx}`}>
                  {sep}
                  {uw}
                </React.Fragment>
              );
            }
            const pLen = getCommonPrefixLen(uw, cw);
            const commonPart = uw.slice(0, pLen);
            const wrongEnding = uw.slice(pLen);
            return (
              <React.Fragment key={`cu-${idx}`}>
                {sep}
                {commonPart}
                {wrongEnding && (
                  <span className="underline decoration-2 underline-offset-2 bg-amber-500/20 rounded px-0.5 line-through">
                    {wrongEnding}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </span>
        <span className="text-muted-foreground font-normal">→</span>
        <span className="font-bold">
          {cWords.map((cw, idx) => {
            const uw = uWords[idx];
            const sep = idx > 0 ? " " : "";
            if (normWord(uw) === normWord(cw)) {
              return (
                <span key={`cc-${idx}`} className="text-emerald-500 dark:text-emerald-400">
                  {sep}
                  {cw}
                </span>
              );
            }
            const pLen = getCommonPrefixLen(uw, cw);
            const commonPart = cw.slice(0, pLen);
            const rightEnding = cw.slice(pLen);
            return (
              <React.Fragment key={`cc-${idx}`}>
                {sep}
                {commonPart && (
                  <span className="text-emerald-500 dark:text-emerald-400">
                    {commonPart}
                  </span>
                )}
                {rightEnding && (
                  <span className="text-amber-500 dark:text-amber-400 bg-amber-500/20 underline decoration-2 underline-offset-4 rounded px-0.5 font-extrabold">
                    {rightEnding}
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </span>
      </span>
    );
  }

  // Fallback (kelime sayıları farklıysa tüm metin üzerinden ortak önek)
  const pLen = getCommonPrefixLen(uTrim, cTrim);
  return (
    <span className="inline-flex items-baseline flex-wrap gap-1.5">
      {uTrim && (
        <span className="text-amber-500 dark:text-amber-400 font-semibold">
          {uTrim.slice(0, pLen)}
          {uTrim.slice(pLen) && (
            <span className="underline decoration-2 underline-offset-2 bg-amber-500/20 rounded px-0.5 line-through">
              {uTrim.slice(pLen)}
            </span>
          )}
        </span>
      )}
      <span className="text-muted-foreground font-normal">→</span>
      <span className="font-bold">
        {cTrim.slice(0, pLen) && (
          <span className="text-emerald-500 dark:text-emerald-400">
            {cTrim.slice(0, pLen)}
          </span>
        )}
        {cTrim.slice(pLen) && (
          <span className="text-amber-500 dark:text-amber-400 bg-amber-500/20 underline decoration-2 underline-offset-4 rounded px-0.5 font-extrabold">
            {cTrim.slice(pLen)}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Uyarı türüne göre ("sign" veya "conjugation") turuncu fark gösterimini döndürür.
 */
export function renderAnswerWarningDiff(
  userAnswer: string,
  correctWord: string,
  warningKind: AnswerWarningKind = "sign"
): React.ReactNode {
  if (warningKind === "conjugation") {
    return renderConjugationDiff(userAnswer, correctWord);
  }
  return renderSignDiff(userAnswer, correctWord);
}

/**
 * Faz 12.1: Boşluk doldurma cümlesindeki (sentenceWithBlank) "___" alanını:
 * - Henüz cevap verilmemişse (isSubmitted === false): "___" olarak bırakır.
 * - Cevap verilmişse ve DOĞRU (ь/ъ veya kişi zamiri fiil çekimi uyarılı) ise: turuncu yazılan kelime + ok + doğru kelimede fark vurgusunu gösterir.
 * - Cevap verilmişse ve DOĞRU ise: doğru kelimeyi yeşil renkte (text-emerald-500 font-bold underline) gösterir.
 * - Cevap verilmişse ve YANLIŞ ise: kullanıcının yanlış cevabını kırmızı üstü çizili (text-rose-500 line-through),
 *   hemen ardından doğru kelimeyi yeşil renkte (text-emerald-500 font-bold underline) gösterir.
 */
export function renderSentenceWithBlank(
  sentence: string,
  isSubmitted: boolean,
  isCorrect: boolean | null,
  correctWord: string,
  userAnswer?: string,
  warningKind?: boolean | AnswerWarningKind | null,
  isGrammarMistake?: boolean
): React.ReactNode {
  if (!sentence) return null;

  // Boşluk karakterlerini bul (___ veya daha fazla alt çizgi)
  const regex = /_{2,}/;
  const match = regex.exec(sentence);

  if (!match) {
    return sentence;
  }

  const before = sentence.slice(0, match.index);
  const after = sentence.slice(match.index + match[0].length);

  if (!isSubmitted) {
    return (
      <>
        {before}
        <span className="font-semibold underline underline-offset-4 decoration-muted-foreground/60">
          ___
        </span>
        {after}
      </>
    );
  }

  // Submitted: Doğru cevap ama ь/ъ veya fiil çekimi uyarılı
  if (isCorrect && warningKind) {
    const resolvedKind: AnswerWarningKind =
      warningKind === "conjugation" ? "conjugation" : "sign";
    return (
      <>
        {before}
        {renderAnswerWarningDiff(userAnswer || "", correctWord, resolvedKind)}
        {after}
      </>
    );
  }

  // Submitted: Doğru cevap
  if (isCorrect) {
    return (
      <>
        {before}
        <span className="text-emerald-500 font-bold underline decoration-2 underline-offset-4">
          {correctWord}
        </span>
        {after}
      </>
    );
  }

  // Submitted: Yanlış cevap (gramer hatasıysa kırmızı-turuncu, diğer yanlışlarda kırmızı)
  const trimmedUser = (userAnswer || "").trim();

  return (
    <>
      {before}
      <span className="inline-flex items-baseline gap-1.5">
        {trimmedUser && (
          <span
            className={`${
              isGrammarMistake
                ? "text-orange-500 dark:text-orange-400"
                : "text-rose-500"
            } line-through font-semibold decoration-2`}
          >
            {trimmedUser}
          </span>
        )}
        <span className="text-emerald-500 font-bold underline decoration-2 underline-offset-4">
          {correctWord}
        </span>
      </span>
      {after}
    </>
  );
}


