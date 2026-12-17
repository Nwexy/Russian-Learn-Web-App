/**
 * Rusça kişi zamirlerine (я, ты, он, она, оно, мы, вы, они) göre fiil çekim modülü.
 *
 * Yalnızca kişi zamirlerinin (şahıs zamirlerinin) yönettiği fiil çekimleri için kullanılır.
 * İsim çekimleri (hal ekleri) veya sıfat çekimleri kapsam dışındadır.
 */

import type { Item } from "@/types";

export type PersonalPronoun = "я" | "ты" | "он" | "она" | "оно" | "мы" | "вы" | "они";

export const PERSONAL_PRONOUNS: readonly PersonalPronoun[] = [
  "я",
  "ты",
  "он",
  "она",
  "оно",
  "мы",
  "вы",
  "они",
] as const;

/** Dinleme (Listening) modunda fiillerle doğal eşleşen kişi zamirleri */
export const LISTENING_PRONOUNS: readonly PersonalPronoun[] = [
  "я",
  "ты",
  "он",
  "она",
  "мы",
  "вы",
  "они",
] as const;

const PRONOUN_SET = new Set<string>(PERSONAL_PRONOUNS);

interface VerbConjugationEntry {
  /** Kişi zamirlerine göre temel çekimler (çoğunlukla şimdiki zaman) */
  forms: Record<PersonalPronoun, string>;
  /** Örnek cümlelerde geçebilen ek çekimli formlar (geçmiş zaman, emir kipi vb.) */
  extraForms?: string[];
  /** Geçmiş zaman kişi eşleşmeleri (örn. я устал, мы смеялись) */
  pastByPronoun?: Partial<Record<PersonalPronoun, string[]>>;
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, "е");
}

/**
 * Müfredattaki tüm fiillerin doğru Rusça çekim tablosu.
 * Anahtarlar normalize edilmiş mastar formlarıdır.
 */
const VERB_CONJUGATIONS: Record<string, VerbConjugationEntry> = {
  знать: {
    forms: {
      я: "знаю",
      ты: "знаешь",
      он: "знает",
      она: "знает",
      оно: "знает",
      мы: "знаем",
      вы: "знаете",
      они: "знают",
    },
  },
  думать: {
    forms: {
      я: "думаю",
      ты: "думаешь",
      он: "думает",
      она: "думает",
      оно: "думает",
      мы: "думаем",
      вы: "думаете",
      они: "думают",
    },
  },
  делать: {
    forms: {
      я: "делаю",
      ты: "делаешь",
      он: "делает",
      она: "делает",
      оно: "делает",
      мы: "делаем",
      вы: "делаете",
      они: "делают",
    },
  },
  говорить: {
    forms: {
      я: "говорю",
      ты: "говоришь",
      он: "говорит",
      она: "говорит",
      оно: "говорит",
      мы: "говорим",
      вы: "говорите",
      они: "говорят",
    },
  },
  читать: {
    forms: {
      я: "читаю",
      ты: "читаешь",
      он: "читает",
      она: "читает",
      оно: "читает",
      мы: "читаем",
      вы: "читаете",
      они: "читают",
    },
  },
  писать: {
    forms: {
      я: "пишу",
      ты: "пишешь",
      он: "пишет",
      она: "пишет",
      оно: "пишет",
      мы: "пишем",
      вы: "пишете",
      они: "пишут",
    },
  },
  идти: {
    forms: {
      я: "иду",
      ты: "идёшь",
      он: "идёт",
      она: "идёт",
      оно: "идёт",
      мы: "идём",
      вы: "идёте",
      они: "идут",
    },
  },
  видеть: {
    forms: {
      я: "вижу",
      ты: "видишь",
      он: "видит",
      она: "видит",
      оно: "видит",
      мы: "видим",
      вы: "видите",
      они: "видят",
    },
  },
  слушать: {
    forms: {
      я: "слушаю",
      ты: "слушаешь",
      он: "слушает",
      она: "слушает",
      оно: "слушает",
      мы: "слушаем",
      вы: "слушаете",
      они: "слушают",
    },
  },
  работать: {
    forms: {
      я: "работаю",
      ты: "работаешь",
      он: "работает",
      она: "работает",
      оно: "работает",
      мы: "работаем",
      вы: "работаете",
      они: "работают",
    },
  },
  жить: {
    forms: {
      я: "живу",
      ты: "живёшь",
      он: "живёт",
      она: "живёт",
      оно: "живёт",
      мы: "живём",
      вы: "живёте",
      они: "живут",
    },
  },
  хотеть: {
    forms: {
      я: "хочу",
      ты: "хочешь",
      он: "хочет",
      она: "хочет",
      оно: "хочет",
      мы: "хотим",
      вы: "хотите",
      они: "хотят",
    },
  },
  брать: {
    forms: {
      я: "беру",
      ты: "берёшь",
      он: "берёт",
      она: "берёт",
      оно: "берёт",
      мы: "берём",
      вы: "берёте",
      они: "берут",
    },
  },
  давать: {
    forms: {
      я: "даю",
      ты: "даёшь",
      он: "даёт",
      она: "даёт",
      оно: "даёт",
      мы: "даём",
      вы: "даёте",
      они: "дают",
    },
  },
  спать: {
    forms: {
      я: "сплю",
      ты: "спишь",
      он: "спит",
      она: "спит",
      оно: "спит",
      мы: "спим",
      вы: "спите",
      они: "спят",
    },
  },
  есть: {
    forms: {
      я: "ем",
      ты: "ешь",
      он: "ест",
      она: "ест",
      оно: "ест",
      мы: "едим",
      вы: "едите",
      они: "едят",
    },
  },
  пить: {
    forms: {
      я: "пью",
      ты: "пьёшь",
      он: "пьёт",
      она: "пьёт",
      оно: "пьёт",
      мы: "пьём",
      вы: "пьёте",
      они: "пьют",
    },
  },
  отдыхать: {
    forms: {
      я: "отдыхаю",
      ты: "отдыхаешь",
      он: "отдыхает",
      она: "отдыхает",
      оно: "отдыхает",
      мы: "отдыхаем",
      вы: "отдыхаете",
      они: "отдыхают",
    },
  },
  опаздывать: {
    forms: {
      я: "опаздываю",
      ты: "опаздываешь",
      он: "опаздывает",
      она: "опаздывает",
      оно: "опаздывает",
      мы: "опаздываем",
      вы: "опаздываете",
      они: "опаздывают",
    },
  },
  устать: {
    forms: {
      я: "устал",
      ты: "устал",
      он: "устал",
      она: "устала",
      оно: "устало",
      мы: "устали",
      вы: "устали",
      они: "устали",
    },
    extraForms: ["устану", "устанешь", "устанет", "устанем", "устанете", "устанут"],
    pastByPronoun: {
      я: ["устал", "устала"],
      ты: ["устал", "устала"],
      он: ["устал"],
      она: ["устала"],
      оно: ["устало"],
      мы: ["устали"],
      вы: ["устали"],
      они: ["устали"],
    },
  },
  скучать: {
    forms: {
      я: "скучаю",
      ты: "скучаешь",
      он: "скучает",
      она: "скучает",
      оно: "скучает",
      мы: "скучаем",
      вы: "скучаете",
      они: "скучают",
    },
  },
  бояться: {
    forms: {
      я: "боюсь",
      ты: "боишься",
      он: "боится",
      она: "боится",
      оно: "боится",
      мы: "боимся",
      вы: "боитесь",
      они: "боятся",
    },
  },
  смеяться: {
    forms: {
      я: "смеюсь",
      ты: "смеёшься",
      он: "смеётся",
      она: "смеётся",
      оно: "смеётся",
      мы: "смеёмся",
      вы: "смеётесь",
      они: "смеются",
    },
    extraForms: ["смеялся", "смеялась", "смеялось", "смеялись"],
    pastByPronoun: {
      я: ["смеялся", "смеялась"],
      ты: ["смеялся", "смеялась"],
      он: ["смеялся"],
      она: ["смеялась"],
      оно: ["смеялось"],
      мы: ["смеялись"],
      вы: ["смеялись"],
      они: ["смеялись"],
    },
  },
  плакать: {
    forms: {
      я: "плачу",
      ты: "плачешь",
      он: "плачет",
      она: "плачет",
      оно: "плачет",
      мы: "плачем",
      вы: "плачете",
      они: "плачут",
    },
  },
  волноваться: {
    forms: {
      я: "волнуюсь",
      ты: "волнуешься",
      он: "волнуется",
      она: "волнуется",
      оно: "волнуется",
      мы: "волнуемся",
      вы: "волнуетесь",
      они: "волнуются",
    },
    extraForms: ["волнуйся", "волнуйтесь"],
  },
  покупать: {
    forms: {
      я: "покупаю",
      ты: "покупаешь",
      он: "покупает",
      она: "покупает",
      оно: "покупает",
      мы: "покупаем",
      вы: "покупаете",
      они: "покупают",
    },
  },
  продавать: {
    forms: {
      я: "продаю",
      ты: "продаёшь",
      он: "продаёт",
      она: "продаёт",
      оно: "продаёт",
      мы: "продаём",
      вы: "продаёте",
      они: "продают",
    },
  },
  платить: {
    forms: {
      я: "плачу",
      ты: "платишь",
      он: "платит",
      она: "платит",
      оно: "платит",
      мы: "платим",
      вы: "платите",
      они: "платят",
    },
  },
  понимать: {
    forms: {
      я: "понимаю",
      ты: "понимаешь",
      он: "понимает",
      она: "понимает",
      оно: "понимает",
      мы: "понимаем",
      вы: "понимаете",
      они: "понимают",
    },
  },
};

/**
 * Bir öğenin Rusça fiil (mastar) olup olmadığını belirler.
 */
export function isVerbItem(item: Pick<Item, "ru" | "en" | "tags">): boolean {
  if (!item.ru) return false;
  const ruNorm = norm(item.ru);
  if (ruNorm.includes(" ")) return false;
  if (VERB_CONJUGATIONS[ruNorm]) return true;
  if (item.tags?.includes("verb")) return true;
  const enLower = (item.en || "").trim().toLowerCase();
  if (enLower.startsWith("to ") && /(ть|ти|чь|ться|тись|чься)$/i.test(ruNorm)) {
    return true;
  }
  return false;
}

/**
 * Verilen mastar fiili belirtilen kişi zamirine göre çekimler.
 * Önce müfredat tablosuna bakar; tabloda yoksa I. grup (-ать/-ять) ve II. grup (-ить)
 * kurallı şimdiki zaman çekimini uygular.
 */
export function conjugateVerb(
  infinitive: string,
  pronoun: PersonalPronoun
): string | null {
  const key = norm(infinitive);
  const entry = VERB_CONJUGATIONS[key];
  if (entry) {
    return entry.forms[pronoun];
  }

  // Kurallı I. Grup (-ать / -ять)
  if ((key.endsWith("ать") || key.endsWith("ять")) && key.length >= 4) {
    const stem = key.slice(0, -2);
    const endings: Record<PersonalPronoun, string> = {
      я: "ю",
      ты: "ешь",
      он: "ет",
      она: "ет",
      оно: "ет",
      мы: "ем",
      вы: "ете",
      они: "ют",
    };
    return stem + endings[pronoun];
  }

  // Kurallı II. Grup (-ить)
  if (key.endsWith("ить") && key.length >= 4) {
    const stem = key.slice(0, -3);
    const endings: Record<PersonalPronoun, string> = {
      я: "ю",
      ты: "ишь",
      он: "ит",
      она: "ит",
      оно: "ит",
      мы: "им",
      вы: "ите",
      они: "ят",
    };
    return stem + endings[pronoun];
  }

  return null;
}

/**
 * Bir mastar fiilin bilinen tüm çekimli formlarını (mastar dahil) döndürür.
 * Cümle içinde çekimli fiil eşleştirirken kök çakışmasını (örn. писать -> письмо) önler.
 */
export function getKnownVerbForms(infinitive: string): string[] {
  const key = norm(infinitive);
  const entry = VERB_CONJUGATIONS[key];
  if (!entry) return [];

  const set = new Set<string>([key]);
  Object.values(entry.forms).forEach((f) => set.add(f));
  entry.extraForms?.forEach((f) => set.add(f));
  if (entry.pastByPronoun) {
    Object.values(entry.pastByPronoun).forEach((arr) =>
      arr?.forEach((f) => set.add(f))
    );
  }
  return Array.from(set);
}

/**
 * Verilen çekimli fiilin verilen kişi zamiriyle uyumlu olup olmadığını kontrol eder.
 */
function verbFormMatchesPronoun(
  infinitive: string,
  pronoun: PersonalPronoun,
  wordInSentence: string
): boolean {
  const wordNorm = norm(wordInSentence);
  const key = norm(infinitive);
  const conjugated = conjugateVerb(key, pronoun);
  if (conjugated && norm(conjugated) === wordNorm) {
    return true;
  }
  const entry = VERB_CONJUGATIONS[key];
  const pastList = entry?.pastByPronoun?.[pronoun];
  if (pastList && pastList.some((p) => norm(p) === wordNorm)) {
    return true;
  }
  return false;
}

/**
 * Bir örnek cümlede geçen çekimli fiilin, aynı yan cümle içinde bir kişi zamiri
 * (я, ты, он, она, оно, мы, вы, они) tarafından yönetilip yönetilmediğini tespit eder.
 *
 * - Fiil cümlede zaten mastar halindeyse (örn. "Я стараюсь спать") null döner.
 * - Cümlede kişi zamiri yoksa (örn. "Мой брат работает", "Студент пишет") null döner.
 * - Sadece kişi zamiriyle uyumlu çekimlenmiş fiillerde ilgili kişi zamirini döndürür.
 */
export function detectPronounForVerbInSentence(
  sentence: string,
  verbWordInSentence: string,
  infinitive: string
): PersonalPronoun | null {
  if (!sentence || !verbWordInSentence || !infinitive) return null;

  const infNorm = norm(infinitive);
  const wordNorm = norm(verbWordInSentence);

  // Zaten mastar halindeyse çekim kuralı gerekmez
  if (infNorm === wordNorm) return null;

  // Cümleyi yan cümle sınırlarına göre parçalayarak hedef fiilin geçtiği yan cümleyi bul
  const clauses = sentence.split(/[,;:—–.!?]+/);
  for (const clause of clauses) {
    const words = clause.match(/[а-яёА-ЯЁ]+/g) || [];
    const verbIdx = words.findIndex((w) => norm(w) === wordNorm);
    if (verbIdx === -1) continue;

    // Fiilden önce gelen en yakın kişi zamirini ara (aynı yan cümle içinde)
    for (let i = verbIdx - 1; i >= 0; i--) {
      const candidate = norm(words[i]);
      if (PRONOUN_SET.has(candidate)) {
        const pronoun = candidate as PersonalPronoun;
        if (verbFormMatchesPronoun(infinitive, pronoun, verbWordInSentence)) {
          return pronoun;
        }
      }
    }
  }

  return null;
}

/**
 * Bir cümle/ifade "я не понимаю" gibi doğrudan kişi zamiri + çekimli fiil içeren sabit bir
 * Rusça kalıp ise, kabul edilebilir mastar versiyonunu ("я не понимать") üretir.
 */
export function getAcceptedBasePhraseForPronounExpression(
  phrase: string
): string | null {
  const words = phrase.trim().split(/\s+/);
  if (words.length < 2) return null;

  const firstNorm = norm(words[0]);
  if (!PRONOUN_SET.has(firstNorm)) return null;
  const pronoun = firstNorm as PersonalPronoun;

  // Son kelimeyi (veya "не" sonrasını) bilinen fiil çekimleri arasında ara
  const verbIdx = words.length - 1;
  const verbWordNorm = norm(words[verbIdx]);

  for (const [infinitive, entry] of Object.entries(VERB_CONJUGATIONS)) {
    if (verbWordNorm === infinitive) return null;
    const expectedForm = entry.forms[pronoun];
    const pastForms = entry.pastByPronoun?.[pronoun] || [];
    if (
      norm(expectedForm) === verbWordNorm ||
      pastForms.some((p) => norm(p) === verbWordNorm)
    ) {
      const baseWords = [...words];
      baseWords[verbIdx] = infinitive;
      return baseWords.join(" ");
    }
  }

  return null;
}

/**
 * Dinleme (Listening) modu için bir fiil öğesinden kişi zamirli + çekimli ifade üretir.
 * Örn: "работать" -> { phrase: "я работаю", basePhrase: "я работать", pronoun: "я" }
 */
export function buildListeningPronounVerb(
  item: Pick<Item, "ru" | "en" | "tags">
): { phrase: string; basePhrase: string; pronoun: PersonalPronoun } | null {
  if (!isVerbItem(item)) return null;
  const pronoun =
    LISTENING_PRONOUNS[Math.floor(Math.random() * LISTENING_PRONOUNS.length)];
  const conjugated = conjugateVerb(item.ru, pronoun);
  if (!conjugated) return null;
  return {
    phrase: `${pronoun} ${conjugated}`,
    basePhrase: `${pronoun} ${item.ru.trim()}`,
    pronoun,
  };
}
