/**
 * Occasions shape suggestions toward what fits where you're going. Each item's fit comes from,
 * in order: its "Good for" tags if it has any (they decide on their own), otherwise words in its
 * name, color and notes, plus what was worn for that occasion before.
 */
import type { Item, Occasion } from './types';

export interface OccasionDef {
  id: Occasion;
  label: string;
  /** For reasons: "fits the gym", "worn for dates before". */
  phrase: string;
  plural: string;
  /** How much the color rules count, relative to Everyday. */
  colorWeight: number;
}

export const OCCASIONS: OccasionDef[] = [
  { id: 'everyday', label: 'Everyday', phrase: 'every day', plural: 'every day', colorWeight: 1 },
  { id: 'casual', label: 'Casual', phrase: 'a casual day', plural: 'casual days', colorWeight: 1 },
  { id: 'class', label: 'Class', phrase: 'class', plural: 'class', colorWeight: 1 },
  { id: 'date', label: 'Date', phrase: 'a date', plural: 'dates', colorWeight: 1.5 },
  { id: 'bars', label: 'Bars', phrase: 'the bars', plural: 'the bars', colorWeight: 1.2 },
  { id: 'club', label: 'Club', phrase: 'the club', plural: 'the club', colorWeight: 1.2 },
  { id: 'formal', label: 'Formal', phrase: 'a formal night', plural: 'formal nights', colorWeight: 1.5 },
  { id: 'gym', label: 'Gym', phrase: 'the gym', plural: 'the gym', colorWeight: 0.5 },
  { id: 'outdoors', label: 'Outdoors', phrase: 'the outdoors', plural: 'the outdoors', colorWeight: 0.8 },
  { id: 'workwear', label: 'Workwear', phrase: 'a workwear look', plural: 'workwear looks', colorWeight: 1 },
  { id: 'job', label: 'Job', phrase: 'work', plural: 'work', colorWeight: 1.3 },
  { id: 'beach', label: 'Beach', phrase: 'the beach', plural: 'the beach', colorWeight: 0.7 },
];

export const occasionDef = (id: Occasion | undefined) => OCCASIONS.find((o) => o.id === id) ?? OCCASIONS[0];
export const occasionKey = (itemId: string, occ: Occasion) => `o:${itemId}|${occ}`;

const w = (words: string) => new RegExp(`\\b(${words})\\b`);

// Word groups, matched on lowercased name + color + notes.
const ATHLETIC = 'gym|athletic|running|runners?|training|trainers|performance|dri ?fit|sweat ?pants?|sweats|joggers?|track ?(pants|jacket|suit)|compression|basketball|workout|tank( top)?|leggings?|mesh shorts';
const DRESSY = 'suit|tuxedo|tux|blazer|sport ?coat|dress shirt|dress pants|slacks|trousers|tie|bow tie|dress shoes|derbys?|derbies|brogues?|loafers?|monk ?straps?|oxford shoes|cufflinks|overcoat|topcoat|tailored|french cuff';
const SMART = 'oxford|button ?(up|down)|ocbd|polo|quarter ?zip|1 4 zip|chinos?|knit|knitwear|sweater|cardigan|merino|cashmere|aran|cable ?knit|turtleneck|mock ?neck|peacoat|pea coat|trench|chelsea|suede|leather (jacket|shoes|boots)';
const CASUAL = 'tee|t ?shirt|tshirt|graphic|hoodie|hooded|sweatshirt|crewneck|sneakers?|jeans|denim|shorts|cap|baseball|snapback|flannel|henley|bomber|joggers?|canvas';
const LOUNGE = 'graphic|hoodie|hooded|shorts|slides|flip ?flops?|sandals|cargo';
const WORKWEAR = 'chore|work (jacket|shirt|boots?)|carhartt|canvas|duck|denim|jeans|selvedge|trucker|flannel|plaid|boots?|moc ?toe|henley|thermal|waffle|overalls?|dungarees|corduroy|cords|utility|field jacket';
const OUTDOORS = 'fleece|puffer|down (jacket|vest)|shell|rain ?(jacket|coat|shell)?|parka|anorak|hiking|hikers?|trail|boots?|beanie|flannel|vest|gilet|cargo|patagonia|north face|arc ?teryx|columbia|merino|quarter ?zip|1 4 zip|windbreaker|gore ?tex|insulated|technical|field jacket';
const BEACH = 'shorts|swim|trunks|board ?shorts|linen|sandals?|slides|flip ?flops?|tank|hawaiian|camp (collar|shirt)|aloha|bucket hat|espadrilles?|seersucker|tee|t ?shirt|polo';
const WINTERY = 'boots?|wool|flannel|fleece|parka|puffer|overcoat|peacoat|sweater|cardigan|corduroy|beanie|turtleneck|suit|blazer|tie|dress pants|slacks';
const JOB = 'jeans|denim|chinos?|khakis?|trousers|dress pants|slacks|leather|loafers?|derbys?|chelsea|boots?|quarter ?zip|1 4 zip|polo|oxford|button ?(up|down)|ocbd|dress shirt|sweater|knit|cardigan|blazer|sport ?coat|merino';

interface Profile { like?: RegExp; avoid?: RegExp; out?: RegExp }

const PROFILES: Record<Occasion, Profile> = {
  everyday: {},
  casual: { like: w(CASUAL), avoid: w('suit|tuxedo|tux|tie|dress shoes|dress pants|slacks') },
  class: { like: w(`${CASUAL}|quarter ?zip|1 4 zip|sweater|chinos?|oxford`), avoid: w('suit|tuxedo|tux|tie') },
  date: { like: w(`${SMART}|bomber|leather jacket|dark (jeans|wash)|blazer|boots?`), avoid: w(LOUNGE), out: w(ATHLETIC) },
  bars: { like: w('jeans|denim|tee|t ?shirt|henley|flannel|button ?(up|down)|oxford|bomber|leather|boots?|sneakers?|chelsea|overshirt|shacket'), avoid: w('suit|tuxedo|tux|tie|blazer'), out: w(ATHLETIC) },
  club: { like: w('black|button ?(up|down)|leather|chelsea|boots?|sneakers?|dark (jeans|wash)|knit|bomber|turtleneck|silk|satin'), avoid: w('flannel|hoodie|hooded|shorts|cargo|fleece|plaid|beanie'), out: w(`${ATHLETIC}|hiking|trail`) },
  formal: { like: w(`${DRESSY}|${SMART}`), avoid: w('jeans|denim|sneakers?|puffer|canvas|cap|baseball'), out: w(`${ATHLETIC}|graphic|hoodie|hooded|shorts|flannel|fleece|flip ?flops?|sandals|slides|cargo|hiking|trail|chore|carhartt|beanie`) },
  gym: { like: w(`${ATHLETIC}|shorts|sneakers?`), out: w(`${DRESSY}|jeans|denim|chinos?|khakis?|boots?|leather|oxford|button ?(up|down)|ocbd|peacoat|trench|corduroy|cords|wool|linen|chelsea|suede`) },
  outdoors: { like: w(OUTDOORS), out: w('suit|tuxedo|tux|tie|bow tie|dress shoes|dress shirt|dress pants|slacks|loafers?|derbys?|derbies|brogues?|monk ?straps?|blazer|sport ?coat') },
  workwear: { like: w(WORKWEAR), avoid: w(`${DRESSY}|${ATHLETIC}`) },
  job: { like: w(JOB), avoid: w('graphic|hoodie|hooded|shorts|cargo|beanie'), out: w(`${ATHLETIC}|flip ?flops?|slides|sandals|swim|trunks`) },
  beach: { like: w(BEACH), avoid: w('jeans|denim|sneakers?'), out: w(WINTERY) },
};

const textOf = (i: Item) => ` ${[i.name, i.color, i.notes].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

export interface Fit {
  /** False: never suggest this item for this occasion. */
  allowed: boolean;
  score: number;
  /** The item clearly suits the occasion (by its tags or its words). */
  liked: boolean;
}

export function occasionFit(item: Item, occ: Occasion, affinity: Map<string, number>): Fit {
  if (occ === 'everyday') return { allowed: true, score: 0, liked: false };
  const learned = 0.8 * (affinity.get(occasionKey(item.id, occ)) ?? 0);
  if (item.occasions?.length) {
    return item.occasions.includes(occ) ? { allowed: true, score: 1.5 + learned, liked: true } : { allowed: false, score: 0, liked: false };
  }
  const p = PROFILES[occ];
  const t = textOf(item);
  if (p.out?.test(t)) return { allowed: false, score: 0, liked: false };
  const liked = !!p.like?.test(t);
  const avoided = !!p.avoid?.test(t);
  return { allowed: true, score: (liked ? 1.2 : 0) - (avoided ? 1.5 : 0) + learned, liked: liked && !avoided };
}
