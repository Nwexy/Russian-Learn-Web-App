/**
 * İçerik yönetimi modülü.
 * content/ klasöründeki JSON dosyalarını okuyup Dexie'ye yükler.
 * Yoksa ekle, varsa güncelle (upsert) mantığıyla çalışır.
 */

import { db } from "@/lib/db";
import { UNIT_MODULES } from "@/lib/units-registry";
import type { UnitData, Item, Lang } from "@/types";

/**
 * Tüm ünite verilerini merkezi kayıt dosyasından (lib/units-registry.ts) okur.
 * Yeni ünite eklemek için content/ klasörüne JSON ekleyip lib/units-registry.ts'ye kaydedin.
 */

/**
 * Arayüz diline göre ünite başlığını döndürür.
 * uiLang "tr" ise titleTr, "en" ise titleEn kullanılır.
 */
export function getUnitTitle(unit: { titleTr: string; titleEn: string }, uiLang: Lang): string {
  return uiLang === "tr" ? unit.titleTr : unit.titleEn;
}

/**
 * Ünitede alıştırma/test yapılabilecek (type="word") öğe var mı?
 * Sadece harf içeren üniteler (alfabe) için false döner.
 */
export function unitHasExercises(unit: { items: { type: string }[] }): boolean {
  return unit.items.some((i) => i.type === "word");
}

/**
 * Tüm üniteleri döndürür (başlık ve meta bilgi).
 * Sayfalar arası navigasyonda kullanılır.
 */
export function getAllUnits(): {
  id: string;
  titleTr: string;
  titleEn: string;
  level: string;
  itemCount: number;
  hasExercises: boolean;
}[] {
  return UNIT_MODULES.map((unit) => ({
    id: unit.id,
    titleTr: unit.titleTr,
    titleEn: unit.titleEn,
    level: unit.level,
    itemCount: unit.items.length,
    hasExercises: unitHasExercises(unit),
  }));
}

/**
 * Belirli bir ünitenin verisini döndürür.
 */
export function getUnitById(unitId: string): UnitData | undefined {
  if (!unitId) return undefined;
  return UNIT_MODULES.find(
    (u) => u.id === unitId || unitId.startsWith(u.id) || u.id.startsWith(unitId)
  );
}

/**
 * Tüm ünitelerin öğelerini Dexie'ye yükler (upsert).
 * Uygulama ilk açılışta veya içerik güncellendiğinde çağrılır.
 *
 * - Yoksa ekler (put).
 * - Varsa günceller (put aynı id ile üzerine yazar).
 */
export async function seedDatabase(): Promise<void> {
  const validIds = new Set<string>();

  for (const unit of UNIT_MODULES) {
    const items: Item[] = unit.items.map((raw) => {
      validIds.add(raw.id);
      return {
        id: raw.id,
        unitId: unit.id,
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
      };
    });

    // bulkPut: varsa güncelle, yoksa ekle
    await db.items.bulkPut(items);
  }

  // JSON dosyalarından kaldırılan eski/mükerrer öğeleri Dexie items tablosundan temizle
  const existingKeys = await db.items.toCollection().primaryKeys();
  const staleIds = (existingKeys as string[]).filter((id) => !validIds.has(id));
  if (staleIds.length > 0) {
    await db.items.bulkDelete(staleIds);
  }
}

// Faz 7.6 & 11.5: Doğrusal ilerleme ve kilit aşma re-export
export { isUnitUnlocked, setForceUnlocked } from "@/lib/progress";

// Faz 11.2 & 11.3: Ekstra kelimeler ve sözlük
export { extractExtraWords, EXTRA_WORDS_DICTIONARY } from "@/lib/extraWords";

// Faz 11.4: Sayı öğesi kontrolü re-export
export { isNumberItem } from "@/lib/srs";
