/**
 * Ana sayfa — Ünite listesi, hoş geldiniz bölümü ve bugünün tekrarı kartı.
 * content/ klasöründeki tüm üniteleri listeler.
 * Arayüz dili uiLang'e göre gösterilir.
 */

"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getAllUnits, getUnitTitle, extractExtraWords } from "@/lib/content";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { db } from "@/lib/db";
import { getDueCards, isNumberItem } from "@/lib/srs";
import { getAllReviews } from "@/lib/reviews";
import { getMistakeCount } from "@/lib/mistakes";
import { getUnitStatus, isUnitUnlocked, setForceUnlocked } from "@/lib/progress";
import { loadGrammarNotes } from "@/lib/grammar";
import { getAllGrammarProgress } from "@/lib/grammar-progress";
import { FlagRu } from "@/components/icons/flag-icons";
import { Lock, Map, CheckCircle2, Clock, Circle } from "lucide-react";
import { RatingGuidePopover } from "@/components/rating-guide-popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { FaqOnboarding } from "@/components/faq-onboarding";
import { HomeGuide } from "@/components/HomeGuide";
import { DesktopUnitNav } from "@/components/DesktopUnitNav";
import type { Item, Review, UnitStatus, Progress } from "@/types";

export default function HomePage() {
  const router = useRouter();
  const units = getAllUnits();
  const { uiLang } = useLang();
  const t = getMessages(uiLang);

  /** Bugün tekrar edilecek kart sayısı */
  const [dueCount, setDueCount] = useState<number>(0);
  const [mistakeCount, setMistakeCount] = useState<number>(0);
  const [grammarStats, setGrammarStats] = useState({ completed: 0, total: 0 });
  const [unitStatuses, setUnitStatuses] = useState<Record<string, UnitStatus>>({});
  const [allProgress, setAllProgress] = useState<Progress[]>([]);
  const [selectedLockedUnitId, setSelectedLockedUnitId] = useState<string | null>(null);
  const [unlockDialogOpen, setUnlockDialogOpen] = useState<boolean>(false);
  const [mobileJumpOpen, setMobileJumpOpen] = useState<boolean>(false);
  const [activeLevel, setActiveLevel] = useState<"A1" | "A2">("A1");
  const [loading, setLoading] = useState(true);

  const a1Units = units.filter((u) => u.level === "A0" || u.level === "A1");
  const a2Units = units.filter((u) => u.level === "A2");
  const displayedUnits = activeLevel === "A1" ? a1Units : a2Units;
  const a1CompletedCount = a1Units.filter((u) => unitStatuses[u.id] === "completed").length;
  const a2CompletedCount = a2Units.filter((u) => unitStatuses[u.id] === "completed").length;

  const handleLockedClick = (unitId: string) => {
    setSelectedLockedUnitId(unitId);
    setUnlockDialogOpen(true);
  };

  const handleConfirmUnlock = async () => {
    if (!selectedLockedUnitId) return;
    const targetId = selectedLockedUnitId;
    await setForceUnlocked(targetId);
    setUnlockDialogOpen(false);
    setSelectedLockedUnitId(null);
    router.push(`/unit/${targetId}`);
  };

  useEffect(() => {
    async function fetchDueCount() {
      try {
        // Dexie progress kayıtlarını çek
        const progs: Progress[] = await db.progress.toArray();
        setAllProgress(progs);

        // Sadece dersi tamamlanmış (lessonDone === true) üniteleri filtrele
        const unlockedUnitIds = new Set(
          progs.filter((p) => Boolean(p.lessonDone)).map((p) => p.unitId)
        );

        if (unlockedUnitIds.size === 0) {
          setDueCount(0);
        } else {
          // Sadece tamamlanmış ünitelerin word tipindeki kartları (sayılar hariç - Faz 11.4)
          const allItems: Item[] = await db.items
            .where("type")
            .equals("word")
            .toArray();
          const candidateItems = allItems.filter((item) => !isNumberItem(item));
          const includeAllSetting = await db.settings.get("reviewAllWords");
          const includeAll = includeAllSetting?.value === "true";
          let pool = candidateItems;
          if (includeAll) {
            const extraWords = extractExtraWords(unlockedUnitIds, allItems).filter(
              (item) => !isNumberItem(item)
            );
            pool = [...candidateItems, ...extraWords];
          }
          const reviews: Review[] = await getAllReviews();
          const due = getDueCards(pool, reviews, new Date(), unlockedUnitIds);
          setDueCount(due.length);
        }

        const mc = await getMistakeCount();
        setMistakeCount(mc);
        // Gramer ilerlemesini çek
        const gNotes = loadGrammarNotes();
        const gProgress = await getAllGrammarProgress();
        const gCompleted = gProgress.filter((p) => p.completed).length;
        setGrammarStats({ completed: gCompleted, total: gNotes.length });

        // Ünite durumlarını çek
        const statuses: Record<string, UnitStatus> = {};
        for (const u of units) {
          statuses[u.id] = await getUnitStatus(u.id);
        }
        setUnitStatuses(statuses);
      } catch {
        setDueCount(0);
      } finally {
        setLoading(false);
      }
    }
    fetchDueCount();
  }, []);

  return (
    <div className="page-container">
      {/* Ilk ziyaretci FAQ Onboarding katmani */}
      <FaqOnboarding />

      {/* PC Sol Kenar Hızlı Ünite Menüsü (Faz 12.0) */}
      <DesktopUnitNav
        units={units}
        unitStatuses={unitStatuses}
        allProgress={allProgress}
        onLockedClick={handleLockedClick}
      />

      {/* Hero bölümü */}
      <section className="hero">
        <span className="hero-emoji" style={{ display: "inline-flex", justifyContent: "center", alignItems: "center" }}>
          <FlagRu
            width="84"
            height="56"
            style={{
              width: "84px",
              height: "56px",
              borderRadius: "10px",
              boxShadow: "0 10px 25px rgba(0, 0, 0, 0.35)",
            }}
          />
        </span>
        <h1 className="hero-title">{t.appName}</h1>
        <p className="hero-desc">{t.heroDesc}</p>
      </section>

      {/* PC Yeni Başlayanlar Rehberi (Swiper) */}
      <HomeGuide />

      {/* Mobil Üniteye Atlama Butonu (Faz 12.0) */}
      <div className="md:hidden mb-4">
        <button
          type="button"
          onClick={() => setMobileJumpOpen(true)}
          className="w-full py-3.5 px-4 rounded-xl border border-border/80 bg-card hover:bg-secondary/70 hover:border-accent/60 text-foreground font-semibold flex items-center justify-center gap-2.5 transition-all shadow-sm active:scale-[0.99] cursor-pointer"
        >
          <Map className="w-5 h-5 text-accent" />
          <span className="text-base">{t.jumpToUnit}</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-accent/15 text-accent font-bold ml-1">
            {units.length}
          </span>
        </button>
      </div>

      {/* Bugünün Tekrarı kartı */}
      <section className="review-banner">
        <div className="review-banner-content">
          <div className="review-banner-left">
            <h2 className="review-banner-title">
              <span className="review-banner-icon">🔄</span>
              <span>{t.todayReview}</span>
              <RatingGuidePopover align="left" size={16} />
            </h2>
            <p className="review-banner-desc">
              {loading
                ? "..."
                : dueCount > 0
                  ? `${dueCount} ${t.dueCards}`
                  : t.nothingDue}
            </p>
          </div>
          <Link
            href="/review"
            className={`review-banner-btn ${dueCount === 0 && !loading ? "review-banner-btn-disabled" : ""}`}
            aria-disabled={dueCount === 0 && !loading}
            onClick={(e) => {
              if (dueCount === 0 && !loading) e.preventDefault();
            }}
          >
            {t.study}
          </Link>
        </div>
      </section>

      {/* Alıştırmalar kartı */}
      <section className="review-banner">
        <div className="review-banner-content">
          <div className="review-banner-left">
            <h2 className="review-banner-title">
              <span className="review-banner-icon">✏️</span>
              {t.practiceTitle}
            </h2>
            <p className="review-banner-desc">{t.practiceDesc}</p>
          </div>
          <Link href="/practice" className="review-banner-btn">
            {t.practice}
          </Link>
        </div>
      </section>

      {/* Yanlışlarım kartı */}
      <section className="review-banner">
        <div className="review-banner-content">
          <div className="review-banner-left">
            <h2 className="review-banner-title">
              <span className="review-banner-icon">📝</span>
              {t.myMistakes}
            </h2>
            <p className="review-banner-desc">
              {mistakeCount > 0
                ? `${mistakeCount} ${t.mistakesCount}`
                : t.noMistakes}
            </p>
          </div>
          <Link
            href="/practice/mistakes"
            className={`review-banner-btn ${mistakeCount === 0 ? "review-banner-btn-disabled" : ""}`}
            aria-disabled={mistakeCount === 0}
            onClick={(e) => {
              if (mistakeCount === 0) e.preventDefault();
            }}
          >
            {t.startMistakesReview}
          </Link>
        </div>
      </section>

      {/* Gramer kartı */}
      <section className="review-banner">
        <div className="review-banner-content">
          <div className="review-banner-left">
            <h2 className="review-banner-title">
              <span className="review-banner-icon" style={{ display: "inline-flex", alignItems: "center" }}>
                <svg
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  style={{ width: "1.25rem", height: "1.25rem" }}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                  />
                </svg>
              </span>
              {t.grammar}
            </h2>
            <p className="review-banner-desc">
              {grammarStats.completed} / {grammarStats.total} {t.grammarCompleted.toLowerCase()}
            </p>
          </div>
          <Link href="/grammar" className="review-banner-btn">
            {t.grammar}
          </Link>
        </div>
      </section>

      {/* Ünite listesi */}
      <section>
        <h2 className="section-title">
          <span className="section-title-icon">📚</span>
          {t.units}
        </h2>

        {/* Genel ilerleme çubuğu */}
        {units.length > 0 && (() => {
          const completedCount = Object.values(unitStatuses).filter((s) => s === "completed").length;
          const totalCount = units.length;
          const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
          return (
            <div className="overall-progress">
              <div className="overall-progress-text">
                {completedCount} / {totalCount} {t.unitsCompleted}
              </div>
              <div className="review-progress-bar">
                <div className="review-progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })()}

        {/* Seviye sekmeleri (A1 / A2) */}
        {units.length > 0 && (
          <div
            role="tablist"
            aria-label={t.level}
            className="grid grid-cols-2 gap-2 p-1.5 mb-5 rounded-xl bg-secondary/70 border border-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeLevel === "A1"}
              onClick={() => setActiveLevel("A1")}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer ${activeLevel === "A1"
                  ? "bg-accent text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                }`}
            >
              <span>{t.a1Level}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${activeLevel === "A1"
                    ? "bg-white/20 text-white"
                    : "bg-card text-muted-foreground border border-border/60"
                  }`}
              >
                {a1CompletedCount}/{a1Units.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeLevel === "A2"}
              onClick={() => setActiveLevel("A2")}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all cursor-pointer ${activeLevel === "A2"
                  ? "bg-accent text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                }`}
            >
              <span>{t.a2Level}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-bold ${activeLevel === "A2"
                    ? "bg-white/20 text-white"
                    : "bg-card text-muted-foreground border border-border/60"
                  }`}
              >
                {a2CompletedCount}/{a2Units.length}
              </span>
            </button>
          </div>
        )}

        {displayedUnits.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">--</div>
            <p className="empty-state-text">{t.noContent}</p>
          </div>
        ) : (
          <div className="units-list">
            {displayedUnits.map((unit) => {
              const status = unitStatuses[unit.id] || "notStarted";
              const isUnlocked = isUnitUnlocked(unit.id, units, allProgress);

              const badgeCls = status === "completed"
                ? "unit-status-completed"
                : status === "inProgress"
                  ? "unit-status-in-progress"
                  : "unit-status-not-started";
              const badgeText = status === "completed"
                ? t.completed
                : status === "inProgress"
                  ? t.inProgress
                  : t.notStarted;

              if (!isUnlocked) {
                return (
                  <div
                    key={unit.id}
                    role="button"
                    tabIndex={0}
                    className="card opacity-60 hover:opacity-85 transition-opacity cursor-pointer select-none relative"
                    onClick={() => handleLockedClick(unit.id)}
                    title={t.confirmUnlockTitle}
                  >
                    <div className="absolute top-4 right-4 text-muted-foreground p-1.5 rounded-full bg-secondary/80">
                      <Lock className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="unit-card-header pr-8">
                      <span className="unit-card-level">{unit.level}</span>
                      <span className="unit-status-badge unit-status-locked">{t.unitLocked}</span>
                      <span className="unit-card-count">
                        {unit.itemCount} {t.items}
                      </span>
                    </div>
                    <h3 className="unit-card-title text-muted-foreground">
                      {getUnitTitle(unit, uiLang)}
                    </h3>
                    <div className="unit-card-arrow text-muted-foreground flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>{t.unitLocked}</span>
                    </div>
                  </div>
                );
              }

              return (
                <Link
                  key={unit.id}
                  href={`/unit/${unit.id}`}
                  className="card card-clickable"
                >
                  <div className="unit-card-header">
                    <span className="unit-card-level">{unit.level}</span>
                    <span className={`unit-status-badge ${badgeCls}`}>{badgeText}</span>
                    <span className="unit-card-count">
                      {unit.itemCount} {t.items}
                    </span>
                  </div>
                  <h3 className="unit-card-title">
                    {getUnitTitle(unit, uiLang)}
                  </h3>
                  <div className="unit-card-arrow">
                    {t.goToUnit} <span>→</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Kilitli Üniteyi Açma Onay Penceresi */}
      <AlertDialog open={unlockDialogOpen} onOpenChange={setUnlockDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.confirmUnlockTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.confirmUnlockDesc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setUnlockDialogOpen(false)}>
              {t.cancel}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmUnlock}>
              {t.confirmUnlockAction}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mobil Üniteye Atlama Pop-up (Faz 12.0) */}
      <Dialog open={mobileJumpOpen} onOpenChange={setMobileJumpOpen}>
        <DialogContent className="max-w-md w-[92vw] p-5 rounded-2xl max-h-[85vh] flex flex-col">
          <DialogHeader className="text-left pb-2.5 border-b border-border/60">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Map className="w-5 h-5 text-accent" />
              <span>{t.unitList}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t.navHelp}
            </DialogDescription>
          </DialogHeader>

          {/* Ünite Listesi */}
          <div className="overflow-y-auto flex-1 space-y-2 py-2 pr-1 max-h-[60vh] custom-scrollbar">
            {units.map((unit) => {
              const isUnlocked = isUnitUnlocked(unit.id, units, allProgress);
              const status = unitStatuses[unit.id] || "notStarted";

              const statusBadgeText = !isUnlocked
                ? t.unitLocked
                : status === "completed"
                  ? t.completed
                  : status === "inProgress"
                    ? t.inProgress
                    : t.notStarted;

              const statusBadgeCls = !isUnlocked
                ? "bg-muted text-muted-foreground border-border/60"
                : status === "completed"
                  ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                  : status === "inProgress"
                    ? "bg-amber-500/15 text-amber-500 border-amber-500/30"
                    : "bg-secondary text-muted-foreground border-border/60";

              return (
                <div
                  key={unit.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setMobileJumpOpen(false);
                    if (!isUnlocked) {
                      handleLockedClick(unit.id);
                    } else {
                      router.push(`/unit/${unit.id}`);
                    }
                  }}
                  className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${!isUnlocked
                      ? "opacity-60 bg-muted/20 border-border/60 hover:opacity-85"
                      : "bg-card border-border hover:border-accent/60 hover:bg-secondary/50 active:scale-[0.99] shadow-xs"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                      {!isUnlocked ? (
                        <Lock className="w-4 h-4 text-muted-foreground" />
                      ) : status === "completed" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : status === "inProgress" ? (
                        <Clock className="w-4 h-4 text-amber-500" />
                      ) : (
                        <Circle className="w-4 h-4 text-muted-foreground/60" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-secondary text-foreground">
                          {unit.level}
                        </span>
                        <h4 className="text-sm font-semibold truncate text-foreground">
                          {getUnitTitle(unit, uiLang)}
                        </h4>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {unit.itemCount} {t.items}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusBadgeCls}`}>
                      {statusBadgeText}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
