/**
 * Rusça kelime çekim (morfoloji) motoru.
 *
 * Bir kelimenin (isim, sıfat, fiil) tüm çekimli hallerini üretir. Bu sayede yazma
 * alıştırmalarında kullanıcının doğru kelimeyi yazıp yanlış gramer formunu seçtiği durum
 * ("Not Quite") tespit edilir ve o kelime için gramer tablosu gösterilir.
 *
 * NOT: Bu modül sadece alıştırma geri bildirimi içindir. /grammar sayfaları ve
 * content/grammar içeriği hiçbir şekilde bu modülden etkilenmez.
 */

import type { Item } from "@/types";
import { conjugateVerb, isVerbItem } from "@/lib/verb-conjugation";
import type { PersonalPronoun } from "@/lib/verb-conjugation";

/* ========================================
   Tipler
   ======================================== */

export type CaseKey = "nom" | "gen" | "dat" | "acc" | "ins" | "prep";

export const CASE_KEYS: readonly CaseKey[] = [
  "nom",
  "gen",
  "dat",
  "acc",
  "ins",
  "prep",
] as const;

export type FormNote = "animate" | "inanimate" | "masculine" | "feminine";

export interface FormVariant {
  form: string;
  note?: FormNote;
}

/** Tablodaki tek bir hücre (birden fazla biçim içerebilir) */
export type FormCell = FormVariant[];

export interface ParadigmRow {
  /** Satır anahtarı: hâl anahtarı (nom, gen...) veya zamir (я, ты...) */
  key: string;
  cells: FormCell[];
}

export type ParadigmKind = "adjective" | "noun" | "verb";

export interface Paradigm {
  kind: ParadigmKind;
  /** Sütun anahtarları: adjective -> m,f,n,pl | noun -> sg,pl | verb -> present|future, past */
  columns: string[];
  rows: ParadigmRow[];
}

/* ========================================
   Yardımcılar
   ======================================== */

const VELAR = "гкх";
const SIBILANT = "жшчщ";
const CONSONANTS = "бвгджзклмнпрстфхцчшщ";

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/ё/g, "е");
}

function stripSigns(s: string): string {
  return s.replace(/[ьъ]/g, "");
}

function isConsonant(ch: string): boolean {
  return CONSONANTS.includes(ch);
}

function cell(...forms: string[]): FormCell {
  return forms.map((form) => ({ form }));
}

type CaseMap = Record<CaseKey, string[]>;

function emptyCaseMap(): CaseMap {
  return { nom: [], gen: [], dat: [], acc: [], ins: [], prep: [] };
}

/* ========================================
   Çekimlenmeyen / çekim tablosu gösterilmeyen kelimeler
   ======================================== */

const NON_INFLECTING = new Set<string>([
  "привет",
  "здравствуйте",
  "спасибо",
  "пожалуйста",
  "да",
  "нет",
  "извините",
  "простите",
  "пока",
  "конечно",
  "может",
  "ничего",
  "удачи",
  "хорошо",
  "плохо",
  "тепло",
  "холодно",
  "жарко",
  "прохладно",
  "пасмурно",
  "дорого",
  "дешево",
  "всегда",
  "сегодня",
  "вчера",
  "завтра",
  "рано",
  "поздно",
  "болит",
  "кофе",
  "метро",
  "пальто",
  "такси",
]);

/* ========================================
   Sıfat çekimi
   ======================================== */

function adjectiveParadigm(lemma: string): Paradigm | null {
  const L = norm(lemma);
  const ending = L.slice(-2);
  if (ending !== "ый" && ending !== "ий" && ending !== "ой") return null;

  const stem = L.slice(0, -2);
  if (!stem) return null;
  const last = stem.slice(-1);
  const velar = VELAR.includes(last);
  const sib = SIBILANT.includes(last);

  const softStem = ending === "ий" && !velar && !sib;
  const sibUnstressed = ending === "ий" && sib;

  let mGen = "ого";
  let mDat = "ому";
  let mPrep = "ом";
  let nNom = "ое";
  let fNom = "ая";
  let fObl = "ой";
  let fAcc = "ую";
  let instr = velar || sib ? "им" : "ым";
  let plVowel = velar || sib ? "и" : "ы";

  if (softStem) {
    mGen = "его";
    mDat = "ему";
    mPrep = "ем";
    nNom = "ее";
    fNom = "яя";
    fObl = "ей";
    fAcc = "юю";
    instr = "им";
    plVowel = "и";
  } else if (sibUnstressed) {
    mGen = "его";
    mDat = "ему";
    mPrep = "ем";
    nNom = "ее";
    fObl = "ей";
    instr = "им";
    plVowel = "и";
  }

  const plNom = stem + plVowel + "е";
  const plGen = stem + plVowel + "х";

  const m: Record<CaseKey, FormCell> = {
    nom: cell(L),
    gen: cell(stem + mGen),
    dat: cell(stem + mDat),
    acc: [
      { form: L, note: "inanimate" },
      { form: stem + mGen, note: "animate" },
    ],
    ins: cell(stem + instr),
    prep: cell(stem + mPrep),
  };
  const f: Record<CaseKey, FormCell> = {
    nom: cell(stem + fNom),
    gen: cell(stem + fObl),
    dat: cell(stem + fObl),
    acc: cell(stem + fAcc),
    ins: cell(stem + fObl),
    prep: cell(stem + fObl),
  };
  const n: Record<CaseKey, FormCell> = {
    nom: cell(stem + nNom),
    gen: cell(stem + mGen),
    dat: cell(stem + mDat),
    acc: cell(stem + nNom),
    ins: cell(stem + instr),
    prep: cell(stem + mPrep),
  };
  const pl: Record<CaseKey, FormCell> = {
    nom: cell(plNom),
    gen: cell(plGen),
    dat: cell(stem + plVowel + "м"),
    acc: [
      { form: plNom, note: "inanimate" },
      { form: plGen, note: "animate" },
    ],
    ins: cell(stem + plVowel + "ми"),
    prep: cell(plGen),
  };

  return {
    kind: "adjective",
    columns: ["m", "f", "n", "pl"],
    rows: CASE_KEYS.map((c) => ({
      key: c,
      cells: [m[c], f[c], n[c], pl[c]],
    })),
  };
}

/* ========================================
   İsim çekimi
   ======================================== */

interface NounSpec {
  animate?: boolean;
  gender?: "m" | "f" | "n";
  sgOnly?: boolean;
  /** Eğik hâllerde kullanılan kök (kaçan ünlü gibi durumlar) */
  stem?: string;
  /** Tekil araç hâli (-ом/-ем belirlenemeyen durumlar) */
  ins?: string;
  /** Yer hâli -у biçimi (в лесу, на полу) */
  loc?: string;
  plNom?: string;
  genPl?: string[];
  sg?: Partial<CaseMap>;
  pl?: Partial<CaseMap>;
  /** Sadece çoğul kullanılan isimlerin tüm formları */
  plOnly?: CaseMap;
  /** Sıfat çekimli isim (ванная, животное, больничный) */
  adjNoun?: "m" | "f" | "n";
}

function plOnly(
  nom: string,
  gen: string,
  dat: string,
  acc: string,
  ins: string,
  prep: string
): CaseMap {
  return {
    nom: [nom],
    gen: [gen],
    dat: [dat],
    acc: [acc],
    ins: [ins],
    prep: [prep],
  };
}

const NOUN_SPECS: Record<string, NounSpec> = {
  // --- Aile ve insanlar ---
  мама: { animate: true },
  папа: { animate: true },
  брат: { animate: true, plNom: "братья", genPl: ["братьев"] },
  сестра: {
    animate: true,
    pl: {
      nom: ["сёстры"],
      gen: ["сестёр"],
      dat: ["сёстрам"],
      acc: ["сестёр"],
      ins: ["сёстрами"],
      prep: ["сёстрах"],
    },
  },
  сын: { animate: true, plNom: "сыновья", genPl: ["сыновей"] },
  дочь: {
    animate: true,
    sg: {
      nom: ["дочь"],
      gen: ["дочери"],
      dat: ["дочери"],
      acc: ["дочь"],
      ins: ["дочерью"],
      prep: ["дочери"],
    },
    pl: {
      nom: ["дочери"],
      gen: ["дочерей"],
      dat: ["дочерям"],
      acc: ["дочерей"],
      ins: ["дочерьми"],
      prep: ["дочерях"],
    },
  },
  бабушка: { animate: true },
  дедушка: { animate: true },
  друг: { animate: true, plNom: "друзья", genPl: ["друзей"] },
  подруга: { animate: true },
  семья: { ins: "семьёй", genPl: ["семей"] },
  человек: {
    animate: true,
    pl: {
      nom: ["люди"],
      gen: ["людей"],
      dat: ["людям"],
      acc: ["людей"],
      ins: ["людьми"],
      prep: ["людях"],
    },
  },
  родители: {
    animate: true,
    plOnly: plOnly("родители", "родителей", "родителям", "родителей", "родителями", "родителях"),
  },
  дети: {
    animate: true,
    plOnly: plOnly("дети", "детей", "детям", "детей", "детьми", "детях"),
  },
  муж: { animate: true, plNom: "мужья", genPl: ["мужей"] },
  жена: {
    animate: true,
    pl: {
      nom: ["жёны"],
      gen: ["жён"],
      dat: ["жёнам"],
      acc: ["жён"],
      ins: ["жёнами"],
      prep: ["жёнах"],
    },
  },
  дядя: { animate: true, genPl: ["дядей"] },
  тетя: {
    animate: true,
    sg: {
      nom: ["тётя"],
      gen: ["тёти"],
      dat: ["тёте"],
      acc: ["тётю"],
      ins: ["тётей"],
      prep: ["тёте"],
    },
    pl: {
      nom: ["тёти"],
      gen: ["тёть"],
      dat: ["тётям"],
      acc: ["тёть"],
      ins: ["тётями"],
      prep: ["тётях"],
    },
  },

  // --- Yiyecek ve içecek ---
  еда: { sgOnly: true },
  мясо: { sgOnly: true },
  рыба: { animate: true },
  яблоко: { plNom: "яблоки", genPl: ["яблок"] },
  чай: { sgOnly: true },
  молоко: { sgOnly: true },
  сахар: { sgOnly: true },
  масло: { sgOnly: true },
  яйцо: { genPl: ["яиц"] },
  картофель: { gender: "m", sgOnly: true },
  хлеб: { sgOnly: true },

  // --- Hobiler ---
  спорт: { sgOnly: true },
  музыка: { sgOnly: true },
  футбол: { sgOnly: true },
  рисование: { sgOnly: true },
  плавание: { sgOnly: true },
  пение: { sgOnly: true },
  готовка: { sgOnly: true },
  рыбалка: { sgOnly: true },
  танцы: { plOnly: plOnly("танцы", "танцев", "танцам", "танцы", "танцами", "танцах") },
  шахматы: { plOnly: plOnly("шахматы", "шахмат", "шахматам", "шахматы", "шахматами", "шахматах") },

  // --- Hava durumu ---
  погода: { sgOnly: true },
  солнце: { sgOnly: true },
  дождь: { gender: "m", ins: "дождём" },
  снег: { sgOnly: true, loc: "снегу" },
  ветер: { stem: "ветр", sgOnly: true },
  облако: { genPl: ["облаков"] },
  туман: { sgOnly: true },
  град: { sgOnly: true },
  влажность: { sgOnly: true },

  // --- Zaman ---
  время: {
    sg: {
      nom: ["время"],
      gen: ["времени"],
      dat: ["времени"],
      acc: ["время"],
      ins: ["временем"],
      prep: ["времени"],
    },
    pl: {
      nom: ["времена"],
      gen: ["времён"],
      dat: ["временам"],
      acc: ["времена"],
      ins: ["временами"],
      prep: ["временах"],
    },
  },
  день: { gender: "m", stem: "дн", ins: "днём", plNom: "дни" },
  год: { loc: "году", genPl: ["годов", "лет"] },
  утро: { genPl: ["утр"] },
  вечер: { plNom: "вечера" },
  полдень: { gender: "m", stem: "полудн", sgOnly: true },
  полночь: { sgOnly: true },

  // --- Ev ---
  дом: { plNom: "дома" },
  кухня: { genPl: ["кухонь"] },
  стул: { plNom: "стулья", genPl: ["стульев"] },
  окно: { genPl: ["окон"] },
  дверь: {
    pl: {
      ins: ["дверьми", "дверями"],
    },
  },
  ключ: { ins: "ключом" },
  ванная: { adjNoun: "f" },
  пол: { loc: "полу" },

  // --- Şehir ---
  город: { plNom: "города" },
  мост: { loc: "мосту" },
  рынок: { stem: "рынк", plNom: "рынки" },

  // --- Giyim ---
  одежда: { sgOnly: true },
  обувь: { sgOnly: true },
  платье: { genPl: ["платьев"] },
  штаны: { plOnly: plOnly("штаны", "штанов", "штанам", "штаны", "штанами", "штанах") },
  носки: { plOnly: plOnly("носки", "носков", "носкам", "носки", "носками", "носках") },
  перчатки: {
    plOnly: plOnly("перчатки", "перчаток", "перчаткам", "перчатки", "перчатками", "перчатках"),
  },
  брюки: { plOnly: plOnly("брюки", "брюк", "брюкам", "брюки", "брюками", "брюках") },
  шорты: { plOnly: plOnly("шорты", "шорт", "шортам", "шорты", "шортами", "шортах") },

  // --- Vücut ---
  глаз: { plNom: "глаза", genPl: ["глаз"] },
  ухо: { plNom: "уши", genPl: ["ушей"] },
  рот: { stem: "рт", loc: "рту" },
  нос: { loc: "носу" },
  врач: { animate: true, ins: "врачом" },
  здоровье: { sgOnly: true },
  сердце: { genPl: ["сердец"] },
  шея: { genPl: ["шей"] },
  палец: { stem: "пальц", plNom: "пальцы" },
  овощи: { plOnly: plOnly("овощи", "овощей", "овощам", "овощи", "овощами", "овощах") },
  фрукты: { plOnly: plOnly("фрукты", "фруктов", "фруктам", "фрукты", "фруктами", "фруктах") },

  // --- Seyahat, iş ---
  поезд: { plNom: "поезда" },
  паспорт: { plNom: "паспорта" },
  таможня: { genPl: ["таможен"] },
  директор: { animate: true, plNom: "директора" },
  отпуск: { plNom: "отпуска" },
  начальник: { animate: true },
  коллега: { animate: true },
  инженер: { animate: true },
  клиент: { animate: true },
  учитель: { animate: true, gender: "m", plNom: "учителя" },
  больничный: { adjNoun: "m" },

  // --- Duygular ---
  любовь: {
    sgOnly: true,
    sg: {
      nom: ["любовь"],
      gen: ["любви"],
      dat: ["любви"],
      acc: ["любовь"],
      ins: ["любовью"],
      prep: ["любви"],
    },
  },
  грусть: { sgOnly: true },
  гордость: { sgOnly: true },
  стыд: { sgOnly: true },
  ревность: { sgOnly: true },
  удивление: { sgOnly: true },

  // --- Alışveriş ---
  деньги: { plOnly: plOnly("деньги", "денег", "деньгам", "деньги", "деньгами", "деньгах") },
  рубль: { gender: "m", ins: "рублём" },
  наличные: {
    plOnly: plOnly("наличные", "наличных", "наличным", "наличные", "наличными", "наличных"),
  },
  примерочная: { adjNoun: "f" },

  // --- Doğa ---
  природа: { sgOnly: true },
  дерево: { plNom: "деревья", genPl: ["деревьев"] },
  цветок: { stem: "цветк", plNom: "цветы", genPl: ["цветов"] },
  лес: { plNom: "леса", loc: "лесу" },
  животное: { animate: true, adjNoun: "n" },
  собака: { animate: true },
  кошка: { animate: true },
  птица: { animate: true },
  лошадь: {
    animate: true,
    pl: {
      ins: ["лошадьми", "лошадями"],
    },
  },
};

/** Dişil -а gövdeli isimlerin tamlayan çoğul biçimi (kaçan ünlü kuralı) */
function feminineGenPlural(stem: string): string {
  const lastCh = stem.slice(-1);
  const prev = stem.slice(-2, -1);
  if (lastCh === "к") {
    if (SIBILANT.includes(prev)) return stem.slice(0, -1) + "ек";
    if (isConsonant(prev) || prev === "й") return stem.slice(0, -1) + "ок";
  }
  return stem;
}

function singularForms(lemma: string, spec: NounSpec): CaseMap {
  const last = lemma.slice(-1);
  const animate = Boolean(spec.animate);
  const res = emptyCaseMap();
  res.nom = [lemma];

  if (isConsonant(last)) {
    // Eril, sert ünsüzle biten (стол, дом, врач, брат...)
    const stem = spec.stem ?? lemma;
    const sibOrTs = "жшчщц".includes(stem.slice(-1));
    res.gen = [stem + "а"];
    res.dat = [stem + "у"];
    res.acc = animate ? [stem + "а"] : [lemma];
    res.ins = [spec.ins ?? stem + (sibOrTs ? "ем" : "ом")];
    res.prep = [stem + "е"];
    if (spec.loc) res.prep.push(spec.loc);
  } else if (last === "й") {
    const stem = lemma.slice(0, -1);
    res.gen = [stem + "я"];
    res.dat = [stem + "ю"];
    res.acc = animate ? [stem + "я"] : [lemma];
    res.ins = [spec.ins ?? stem + "ем"];
    res.prep = [stem + "е"];
  } else if (last === "ь") {
    const stem = spec.stem ?? lemma.slice(0, -1);
    if (spec.gender === "m") {
      res.gen = [stem + "я"];
      res.dat = [stem + "ю"];
      res.acc = animate ? [stem + "я"] : [lemma];
      res.ins = [spec.ins ?? stem + "ем"];
      res.prep = [stem + "е"];
    } else {
      res.gen = [stem + "и"];
      res.dat = [stem + "и"];
      res.acc = [lemma];
      res.ins = [spec.ins ?? stem + "ью"];
      res.prep = [stem + "и"];
    }
  } else if (last === "а") {
    const stem = lemma.slice(0, -1);
    const spelling = (VELAR + SIBILANT).includes(stem.slice(-1));
    res.gen = [stem + (spelling ? "и" : "ы")];
    res.dat = [stem + "е"];
    res.acc = [stem + "у"];
    res.ins = [spec.ins ?? stem + ("жшчщц".includes(stem.slice(-1)) ? "ей" : "ой")];
    res.prep = [stem + "е"];
  } else if (last === "я") {
    const stem = lemma.slice(0, -1);
    const isIya = lemma.endsWith("ия");
    res.gen = [stem + "и"];
    res.dat = [isIya ? stem + "и" : stem + "е"];
    res.acc = [stem + "ю"];
    res.ins = [spec.ins ?? stem + "ей"];
    res.prep = [isIya ? stem + "и" : stem + "е"];
  } else if (last === "о") {
    const stem = lemma.slice(0, -1);
    res.gen = [stem + "а"];
    res.dat = [stem + "у"];
    res.acc = [lemma];
    res.ins = [spec.ins ?? stem + "ом"];
    res.prep = [stem + "е"];
  } else if (last === "е") {
    const stem = lemma.slice(0, -1);
    const isIe = lemma.endsWith("ие");
    const ts = stem.endsWith("ц");
    res.gen = [stem + (ts ? "а" : "я")];
    res.dat = [stem + (ts ? "у" : "ю")];
    res.acc = [lemma];
    res.ins = [spec.ins ?? stem + "ем"];
    res.prep = [isIe ? stem + "и" : lemma];
  } else {
    return res;
  }

  if (spec.sg) {
    for (const key of CASE_KEYS) {
      const override = spec.sg[key];
      if (override) res[key] = override;
    }
  }
  return res;
}

function pluralForms(lemma: string, spec: NounSpec): CaseMap | null {
  if (spec.plOnly) return spec.plOnly;
  const animate = Boolean(spec.animate);
  const last = lemma.slice(-1);

  let plNom: string;
  let gen: string;
  let soft = false;

  if (isConsonant(last)) {
    const stem = spec.stem ?? lemma;
    const l = stem.slice(-1);
    plNom = stem + ((VELAR + SIBILANT).includes(l) ? "и" : "ы");
    gen = stem + (SIBILANT.includes(l) ? "ей" : l === "ц" ? "ев" : "ов");
  } else if (last === "й") {
    const stem = lemma.slice(0, -1);
    plNom = stem + "и";
    gen = stem + "ев";
    soft = true;
  } else if (last === "ь") {
    const stem = spec.stem ?? lemma.slice(0, -1);
    plNom = stem + "и";
    gen = stem + "ей";
    soft = true;
  } else if (last === "а") {
    const stem = lemma.slice(0, -1);
    plNom = stem + ((VELAR + SIBILANT).includes(stem.slice(-1)) ? "и" : "ы");
    gen = feminineGenPlural(stem);
  } else if (last === "я") {
    const stem = lemma.slice(0, -1);
    plNom = stem + "и";
    gen = lemma.endsWith("ия") ? stem + "й" : stem + "ь";
    soft = true;
  } else if (last === "о") {
    const stem = lemma.slice(0, -1);
    plNom = stem + "а";
    gen = stem;
  } else if (last === "е") {
    const stem = lemma.slice(0, -1);
    const ts = stem.endsWith("ц");
    plNom = stem + (ts ? "а" : "я");
    gen = lemma.endsWith("ие") ? stem + "й" : stem + "ей";
    soft = !ts;
  } else {
    return null;
  }

  if (spec.plNom) plNom = spec.plNom;
  const genForms = spec.genPl ?? [gen];

  const base = plNom.slice(0, -1);
  const baseLast = base.slice(-1);
  const softOblique =
    (soft || plNom.endsWith("я")) && !"жшчщц".includes(baseLast);

  const res: CaseMap = {
    nom: [plNom],
    gen: genForms,
    dat: [base + (softOblique ? "ям" : "ам")],
    acc: animate ? genForms : [plNom],
    ins: [base + (softOblique ? "ями" : "ами")],
    prep: [base + (softOblique ? "ях" : "ах")],
  };

  if (spec.pl) {
    for (const key of CASE_KEYS) {
      const override = spec.pl[key];
      if (override) res[key] = override;
    }
  }
  return res;
}

function adjectiveNounParadigm(lemma: string, spec: NounSpec): Paradigm | null {
  const animate = Boolean(spec.animate);
  if (spec.adjNoun === "m" && /(ый|ий|ой)$/.test(lemma)) {
    const stem = lemma.slice(0, -2);
    const sg: CaseMap = {
      nom: [lemma],
      gen: [stem + "ого"],
      dat: [stem + "ому"],
      acc: [animate ? stem + "ого" : lemma],
      ins: [stem + "ым"],
      prep: [stem + "ом"],
    };
    const pl: CaseMap = {
      nom: [stem + "ые"],
      gen: [stem + "ых"],
      dat: [stem + "ым"],
      acc: [animate ? stem + "ых" : stem + "ые"],
      ins: [stem + "ыми"],
      prep: [stem + "ых"],
    };
    return buildNounParadigm(sg, pl);
  }
  if (spec.adjNoun === "f" && lemma.endsWith("ая")) {
    const stem = lemma.slice(0, -2);
    const sg: CaseMap = {
      nom: [lemma],
      gen: [stem + "ой"],
      dat: [stem + "ой"],
      acc: [stem + "ую"],
      ins: [stem + "ой"],
      prep: [stem + "ой"],
    };
    const pl: CaseMap = {
      nom: [stem + "ые"],
      gen: [stem + "ых"],
      dat: [stem + "ым"],
      acc: [animate ? stem + "ых" : stem + "ые"],
      ins: [stem + "ыми"],
      prep: [stem + "ых"],
    };
    return buildNounParadigm(sg, pl);
  }
  if (spec.adjNoun === "n" && lemma.endsWith("ое")) {
    const stem = lemma.slice(0, -2);
    const sg: CaseMap = {
      nom: [lemma],
      gen: [stem + "ого"],
      dat: [stem + "ому"],
      acc: [lemma],
      ins: [stem + "ым"],
      prep: [stem + "ом"],
    };
    const pl: CaseMap = {
      nom: [stem + "ые"],
      gen: [stem + "ых"],
      dat: [stem + "ым"],
      acc: [animate ? stem + "ых" : stem + "ые"],
      ins: [stem + "ыми"],
      prep: [stem + "ых"],
    };
    return buildNounParadigm(sg, pl);
  }
  return null;
}

function buildNounParadigm(sg: CaseMap | null, pl: CaseMap | null): Paradigm | null {
  if (!sg && !pl) return null;
  const columns: string[] = [];
  if (sg) columns.push("sg");
  if (pl) columns.push("pl");
  return {
    kind: "noun",
    columns,
    rows: CASE_KEYS.map((c) => ({
      key: c,
      cells: [
        ...(sg ? [cell(...sg[c])] : []),
        ...(pl ? [cell(...pl[c])] : []),
      ],
    })),
  };
}

function nounParadigm(lemma: string, spec: NounSpec): Paradigm | null {
  if (spec.adjNoun) return adjectiveNounParadigm(lemma, spec);

  if (spec.plOnly) {
    return buildNounParadigm(null, spec.plOnly);
  }

  const last = lemma.slice(-1);
  if (!(isConsonant(last) || "йьаяое".includes(last))) return null;

  const sg = singularForms(lemma, spec);
  const pl = spec.sgOnly ? null : pluralForms(lemma, spec);
  return buildNounParadigm(sg, pl);
}

/* ========================================
   Fiil çekimi
   ======================================== */

const PRONOUN_ROWS: readonly PersonalPronoun[] = [
  "я",
  "ты",
  "он",
  "она",
  "оно",
  "мы",
  "вы",
  "они",
];

/** Bitmiş (perfective) fiillerin gelecek zaman çekimleri */
const PERFECTIVE_FUTURE: Record<string, Record<PersonalPronoun, string>> = {
  устать: {
    я: "устану",
    ты: "устанешь",
    он: "устанет",
    она: "устанет",
    оно: "устанет",
    мы: "устанем",
    вы: "устанете",
    они: "устанут",
  },
};

const IRREGULAR_PAST: Record<string, [string, string, string, string]> = {
  идти: ["шёл", "шла", "шло", "шли"],
  есть: ["ел", "ела", "ело", "ели"],
};

function pastForms(lemma: string): [string, string, string, string] | null {
  const irregular = IRREGULAR_PAST[lemma];
  if (irregular) return irregular;
  if (lemma.endsWith("ться")) {
    const stem = lemma.slice(0, -4);
    return [stem + "лся", stem + "лась", stem + "лось", stem + "лись"];
  }
  if (lemma.endsWith("ть")) {
    const stem = lemma.slice(0, -2);
    return [stem + "л", stem + "ла", stem + "ло", stem + "ли"];
  }
  return null;
}

function verbParadigm(lemma: string): Paradigm | null {
  const past = pastForms(lemma);
  if (!past) return null;
  const future = PERFECTIVE_FUTURE[lemma];

  const rows: ParadigmRow[] = [];
  for (const pronoun of PRONOUN_ROWS) {
    const present = future ? future[pronoun] : conjugateVerb(lemma, pronoun);
    if (!present) return null;

    let pastCell: FormCell;
    if (pronoun === "я" || pronoun === "ты") {
      pastCell = [
        { form: past[0], note: "masculine" },
        { form: past[1], note: "feminine" },
      ];
    } else if (pronoun === "он") pastCell = cell(past[0]);
    else if (pronoun === "она") pastCell = cell(past[1]);
    else if (pronoun === "оно") pastCell = cell(past[2]);
    else pastCell = cell(past[3]);

    rows.push({ key: pronoun, cells: [cell(present), pastCell] });
  }

  return {
    kind: "verb",
    columns: [future ? "future" : "present", "past"],
    rows,
  };
}

/* ========================================
   Genel API
   ======================================== */

const paradigmCache = new Map<string, Paradigm | null>();

type ItemLike = Pick<Item, "ru" | "en" | "tags"> &
  Partial<Pick<Item, "type" | "unitId" | "numberValue">>;

/**
 * Bir öğe için çekim tablosunu döndürür. Çekimlenmeyen kelime/ifadelerde null döner.
 */
export function getParadigm(item: ItemLike): Paradigm | null {
  if (!item || !item.ru) return null;
  if (item.type && item.type !== "word") return null;
  // Sayılar (unit-02) bu çekim tablosunun kapsamı dışındadır
  if (
    item.unitId === "unit-02" ||
    (item.numberValue !== undefined && item.numberValue !== null)
  ) {
    return null;
  }

  const raw = item.ru.trim();
  if (!raw || /\s/.test(raw)) return null;

  const key = norm(raw);
  if (NON_INFLECTING.has(key)) return null;

  if (paradigmCache.has(key)) return paradigmCache.get(key) ?? null;

  let result: Paradigm | null = null;
  const spec = NOUN_SPECS[key];
  const tags = item.tags || [];

  if (isVerbItem(item)) {
    result = verbParadigm(key);
  } else if (
    !spec?.adjNoun &&
    (tags.includes("adjective") ||
      tags.includes("color") ||
      (/(ый|ий|ой)$/.test(key) && !spec?.plOnly))
  ) {
    result = adjectiveParadigm(key);
  } else if (
    tags.includes("adverb") ||
    tags.includes("phrase") ||
    tags.includes("greeting")
  ) {
    result = null;
  } else {
    result = nounParadigm(key, spec ?? {});
  }

  paradigmCache.set(key, result);
  return result;
}

/** Tablodaki tüm biçimleri (normalize edilmemiş) düz liste olarak döndürür */
export function getParadigmForms(paradigm: Paradigm): string[] {
  const forms: string[] = [];
  for (const row of paradigm.rows) {
    for (const c of row.cells) {
      for (const v of c) forms.push(v.form);
    }
  }
  return forms;
}

/**
 * Kullanıcının yazdığı kelime, öğenin çekim tablosundaki herhangi bir biçime
 * karşılık geliyor mu? (ё/е ve ь/ъ farkları yok sayılır)
 *
 * Çağıran taraf cevabın zaten doğru kabul edilmediğini garanti etmelidir; böylece
 * true dönmesi "kelime doğru ama gramer biçimi yanlış" anlamına gelir.
 */
export function isWrongFormOfWord(userInput: string, item: ItemLike): boolean {
  const typed = norm(userInput || "");
  if (!typed) return false;
  const paradigm = getParadigm(item);
  if (!paradigm) return false;

  const typedLoose = stripSigns(typed);
  // Dişil sıfat/isim araç hâlinin eski/alternatif -ою/-ею biçimini de tanı (örn. новою -> новой)
  const typedAlt =
    typed.endsWith("ою")
      ? typed.slice(0, -2) + "ой"
      : typed.endsWith("ею")
        ? typed.slice(0, -2) + "ей"
        : null;

  for (const form of getParadigmForms(paradigm)) {
    const f = norm(form);
    if (
      f === typed ||
      stripSigns(f) === typedLoose ||
      (typedAlt !== null && f === typedAlt)
    ) {
      return true;
    }
  }
  return false;
}

/** Hücre biçimi, verilen cevapla (ё/е, ь/ъ ve -ою/-ой duyarsız) eşleşiyor mu? */
export function formMatches(form: string, answer: string): boolean {
  const f = norm(form);
  const a = norm(answer);
  if (!a) return false;
  if (f === a || stripSigns(f) === stripSigns(a)) return true;
  if (a.endsWith("ою") && f === a.slice(0, -2) + "ой") return true;
  if (a.endsWith("ею") && f === a.slice(0, -2) + "ей") return true;
  return false;
}
