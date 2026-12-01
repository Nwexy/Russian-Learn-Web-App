/**
 * Merkezi ünite veri kayıt modülü — lib/units-registry.ts
 * Tüm A0, A1 ve A2 ünite JSON modüllerini tek bir noktadan dışa aktarır.
 * Hem lib/content.ts hem de lib/extraWords.ts bu kaynağı kullanarak senkronize kalır.
 */

import type { UnitData } from "@/types";

import unitAlphabet from "@/content/unit-00-alphabet.json";
import unitGreetings from "@/content/unit-01-greetings.json";
import unitNumbers from "@/content/unit-02-numbers.json";
import unitColors from "@/content/unit-03-colors.json";
import unitFamily from "@/content/unit-04-family.json";
import unitVerbs from "@/content/unit-05-verbs.json";
import unitAdjectives from "@/content/unit-06-adjectives.json";
import unitFood from "@/content/unit-07-food.json";
import unitHobbies from "@/content/unit-08-hobbies.json";
import unitWeather from "@/content/unit-09-weather.json";
import unitTime from "@/content/unit-10-time.json";
import unitHouse from "@/content/unit-11-house.json";
import unitCity from "@/content/unit-12-city.json";
import unitClothes from "@/content/unit-13-clothes.json";
import unitBody from "@/content/unit-14-body.json";
import unitTravel from "@/content/unit-15-travel.json";
import unitWork from "@/content/unit-16-work.json";
import unitFeelings from "@/content/unit-17-feelings.json";
import unitShopping from "@/content/unit-18-shopping.json";
import unitNature from "@/content/unit-19-nature.json";

export const UNIT_MODULES: UnitData[] = [
  unitAlphabet as UnitData,
  unitGreetings as UnitData,
  unitNumbers as UnitData,
  unitColors as UnitData,
  unitFamily as UnitData,
  unitVerbs as UnitData,
  unitAdjectives as UnitData,
  unitFood as UnitData,
  unitHobbies as UnitData,
  unitWeather as UnitData,
  unitTime as UnitData,
  unitHouse as UnitData,
  unitCity as UnitData,
  unitClothes as UnitData,
  unitBody as UnitData,
  unitTravel as UnitData,
  unitWork as UnitData,
  unitFeelings as UnitData,
  unitShopping as UnitData,
  unitNature as UnitData,
];
