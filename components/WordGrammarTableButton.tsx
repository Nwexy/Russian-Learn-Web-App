/**
 * Yazma alıştırmalarında kelime doğru ancak gramer biçimi yanlış ("Not Quite")
 * olduğunda gösterilen turuncu-sarı "Gramer Tablosunu Aç / Open Grammar Table"
 * tetikleyici butonu ve o kelimeye özel çekim tablosu paneli.
 *
 * NOT: Sadece alıştırma geri bildirimi içindir; /grammar sayfalarına dokunmaz.
 */

"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Table2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { getParadigm, formMatches } from "@/lib/morphology";
import type { CaseKey, FormVariant, Paradigm } from "@/lib/morphology";
import type { Item, Lang } from "@/types";

export interface WordGrammarTableButtonProps {
  item: Pick<Item, "id" | "ru" | "tr" | "en" | "pronunciationEn" | "tags"> &
    Partial<Pick<Item, "type" | "unitId" | "numberValue">>;
  userAnswer?: string;
  correctAnswer?: string;
  /** Birden fazla yanlış kelimede düğmeyi ayırt etmek için opsiyonel ek etiket */
  labelSuffix?: string;
}

const PRONOUN_HINTS: Record<string, { tr: string; en: string }> = {
  я: { tr: "ben", en: "I" },
  ты: { tr: "sen", en: "you" },
  он: { tr: "o - eril", en: "he" },
  она: { tr: "o - dişil", en: "she" },
  оно: { tr: "o - nötr", en: "it" },
  мы: { tr: "biz", en: "we" },
  вы: { tr: "siz", en: "you pl." },
  они: { tr: "onlar", en: "they" },
};

function getMeaning(item: Pick<Item, "tr" | "en">, lang: Lang): string {
  const primary = lang === "tr" ? item.tr : item.en;
  const fallback = lang === "tr" ? item.en : item.tr;
  return primary || fallback || "";
}

function getPrepositionalPrefix(form: string): string {
  return /^[аеёиоуыэюя]/i.test(form.trim()) ? "(об) " : "(о) ";
}

export function WordGrammarTableButton({
  item,
  userAnswer,
  correctAnswer,
  labelSuffix,
}: WordGrammarTableButtonProps) {
  const { uiLang, translationLang, showPronunciation } = useLang();
  const t = getMessages(uiLang);
  const [open, setOpen] = useState(false);

  const paradigm: Paradigm | null = useMemo(() => getParadigm(item), [item]);

  // Soru değiştiğinde açık paneli otomatik kapat
  useEffect(() => {
    setOpen(false);
  }, [item.id, correctAnswer]);

  if (!paradigm) return null;

  const meaning = getMeaning(item, translationLang);

  const kindLabel =
    paradigm.kind === "adjective"
      ? t.grammarWordTypeAdjective
      : paradigm.kind === "verb"
        ? t.grammarWordTypeVerb
        : t.grammarWordTypeNoun;

  const firstColHeader =
    paradigm.kind === "verb" ? t.grammarColPronoun : t.grammarColCase;

  const getColumnLabel = (col: string): string => {
    switch (col) {
      case "m":
        return t.grammarColMasculine;
      case "f":
        return t.grammarColFeminine;
      case "n":
        return t.grammarColNeuter;
      case "pl":
        return t.grammarColPlural;
      case "sg":
        return t.grammarColSingular;
      case "present":
        return t.grammarColPresent;
      case "future":
        return t.grammarColFuture;
      case "past":
        return t.grammarColPast;
      default:
        return col;
    }
  };

  const getCaseRowMeta = (key: CaseKey): { title: string; hint: string } => {
    switch (key) {
      case "nom":
        return { title: t.grammarCaseNom, hint: t.grammarCaseNomHint };
      case "gen":
        return { title: t.grammarCaseGen, hint: t.grammarCaseGenHint };
      case "dat":
        return { title: t.grammarCaseDat, hint: t.grammarCaseDatHint };
      case "acc":
        return { title: t.grammarCaseAcc, hint: t.grammarCaseAccHint };
      case "ins":
        return { title: t.grammarCaseIns, hint: t.grammarCaseInsHint };
      case "prep":
        return { title: t.grammarCasePrep, hint: t.grammarCasePrepHint };
    }
  };

  const isMistakeContext = Boolean(correctAnswer);

  const renderVariant = (
    variant: FormVariant,
    rowKey: string,
    idx: number
  ) => {
    const isCorrectForm = Boolean(correctAnswer) && formMatches(variant.form, correctAnswer!);
    const isUserForm =
      !isCorrectForm && Boolean(userAnswer) && formMatches(variant.form, userAnswer!);
    const prefix =
      paradigm.kind !== "verb" && rowKey === "prep" && idx === 0
        ? getPrepositionalPrefix(variant.form)
        : "";

    const noteText =
      variant.note === "animate"
        ? t.grammarAnimate
        : variant.note === "inanimate"
          ? t.grammarInanimate
          : variant.note === "masculine"
            ? t.grammarMasculineNote
            : variant.note === "feminine"
              ? t.grammarFeminineNote
              : null;

    return (
      <div key={`${variant.form}-${idx}`} className="leading-snug">
        {prefix && (
          <span className="text-muted-foreground font-normal">{prefix}</span>
        )}
        <span
          className={
            isCorrectForm
              ? "inline-block px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold"
              : isUserForm
                ? "inline-block px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold"
                : "text-foreground"
          }
        >
          {variant.form}
        </span>
        {noteText && (
          <span className="ml-1 text-xs italic text-muted-foreground">
            ({noteText})
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="block">
        <button
          type="button"
          className={isMistakeContext ? "grammar-table-trigger" : "grammar-table-trigger-subtle"}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
        >
          <Table2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {labelSuffix ? `${t.openGrammarTable} (${labelSuffix})` : t.openGrammarTable}
          </span>
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl w-[95vw] p-5 sm:p-6">
          <DialogHeader className="text-left">
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <DialogTitle className="text-xl font-bold">
                {item.ru}
              </DialogTitle>
              <span
                className={
                  isMistakeContext
                    ? "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                    : "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-accent/10 text-accent border border-accent/25"
                }
              >
                {kindLabel}
              </span>
              {meaning && (
                <span className="text-sm text-muted-foreground">
                  — {meaning}
                </span>
              )}
              {showPronunciation && item.pronunciationEn && (
                <span className="text-xs text-muted-foreground">
                  [{item.pronunciationEn}]
                </span>
              )}
            </div>
            <DialogDescription className="text-left">
              {isMistakeContext ? t.grammarTableDesc : t.grammarTableRefDesc}
            </DialogDescription>
          </DialogHeader>

          {/* Kullanıcının cevabı vs Doğru cevap özeti (yalnızca alıştırma hata geri bildiriminde) */}
          {isMistakeContext && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
              {userAnswer?.trim() && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/10 border border-orange-500/25 text-orange-600 dark:text-orange-400 font-medium">
                  <span>{t.grammarYourAnswer}:</span>
                  <strong className="font-bold">{userAnswer.trim()}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{t.showCorrect}:</span>
                <strong className="font-bold">{correctAnswer}</strong>
              </span>
            </div>
          )}

          {/* Kelimeye özel çekim tablosu */}
          <div className="w-full overflow-x-auto -mx-1 px-1">
            <table className="w-full text-left border-collapse min-w-[460px]">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-3 pr-4 text-sm font-semibold text-foreground whitespace-nowrap">
                    {firstColHeader}
                  </th>
                  {paradigm.columns.map((col) => (
                    <th
                      key={col}
                      className="py-3 px-3 text-sm font-semibold text-foreground whitespace-nowrap"
                    >
                      {getColumnLabel(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paradigm.rows.map((row) => {
                  const isVerb = paradigm.kind === "verb";
                  const pronounHint = isVerb
                    ? PRONOUN_HINTS[row.key]?.[uiLang === "tr" ? "tr" : "en"]
                    : null;
                  const caseMeta = !isVerb
                    ? getCaseRowMeta(row.key as CaseKey)
                    : null;

                  return (
                    <tr
                      key={row.key}
                      className="border-b border-border/60 last:border-b-0 hover:bg-secondary/30 transition-colors"
                    >
                      <td className="py-3.5 pr-4 align-top text-sm whitespace-nowrap">
                        {isVerb ? (
                          <span>
                            <strong className="font-semibold text-foreground">
                              {row.key}
                            </strong>
                            {pronounHint && (
                              <span className="ml-1.5 italic text-muted-foreground font-normal">
                                ({pronounHint})
                              </span>
                            )}
                          </span>
                        ) : (
                          caseMeta && (
                            <span>
                              <strong className="font-semibold text-foreground">
                                {caseMeta.title}
                              </strong>{" "}
                              <span className="italic text-muted-foreground font-normal">
                                ({caseMeta.hint})
                              </span>
                            </span>
                          )
                        )}
                      </td>
                      {row.cells.map((cellVariants, colIdx) => (
                        <td
                          key={`${row.key}-${colIdx}`}
                          className="py-3.5 px-3 align-top text-sm space-y-1 whitespace-nowrap"
                        >
                          {cellVariants.map((variant, vIdx) =>
                            renderVariant(variant, row.key, vIdx)
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default WordGrammarTableButton;

