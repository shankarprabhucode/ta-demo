/**
 * Protected-ground wording in a job description, found by fixed patterns rather than by the AI: it runs whether or not
 * Extract criteria ran, failed or had its answer filtered, and it is the same every time. It finds wording for a
 * person to review; it decides nothing (grounds from the Ontario Human Rights Code, plus asks such as a photograph).
 */

export type Ground = 'Age' | 'Sex' | 'Family status' | 'Citizenship or origin' | 'Disability' | 'Creed' | 'Appearance';

export interface BiasFinding {
  /** The JD sentence or bullet, as written. */
  sentence: string;
  grounds: Ground[];
  /** The words that matched, as written in the sentence. */
  terms: string[];
}

const PATTERNS: [Ground, RegExp][] = [
  // Age: limits and ranges, youth and seniority proxies, and asking for a date of birth or age.
  // A cap or a range on years of experience is not here: a role is sized to a level, and the cap is a criterion like any other.
  ['Age', /\b(?:under|over|below|above|younger than|older than|no older than)\s+(?:the age of\s+)?\d{2}\s+years?\s+(?:of age|old)\b/gi],
  ['Age', /\b\d{2}\s*(?:-|–|to|and)\s*\d{2}\s+years?\s+(?:old|of age)\b/gi],
  ['Age', /\bage(?:d)?\s+(?:between|under|over|below|above)\s+\d{2}\b/gi],
  ['Age', /\b(?:young|younger|youthful)\b/gi],
  ['Age', /\bdigital natives?\b/gi],
  ['Age', /\brecent (?:university |college )?(?:graduates?|grads?)\b/gi],
  ['Age', /\bgraduated (?:in|after) \d{4}(?: or later)?\b/gi],
  ['Age', /\b(?:older workers?|nearing retirement|retirees?)\b/gi],
  ['Age', /\b(?:in (?:its|their|your|our) )?(?:twenties|thirties|20s|30s)\b/gi],
  ['Age', /\b(?:date of birth|your age)\b/gi],
  // Sex: a preferred sex, duties given by sex, gendered words and pronouns, and asking for gender.
  ['Sex', /\b(?:male|female)(?:\s+candidates?|\s+applicants?)?\b/gi],
  ['Sex', /\b(?:men|women|ladies|gentlemen)\b/gi],
  ['Sex', /\blike a (?:man|woman)\b/gi],
  ['Sex', /\b(?:guy|guys|manpower|chairman|salesman|foreman)\b/gi],
  ['Sex', /\b(?:he|his|him|she|her|hers)\b/gi],
  ['Sex', /\bgender\b/gi],
  // Family and marital status.
  ['Family status', /\b(?:must be|should be|preferably|ideally) (?:single|married|unmarried)\b/gi],
  ['Family status', /\bno (?:kids|children|family commitments|dependants|dependents)\b/gi],
  ['Family status', /\b(?:pregnan\w*|maternity|marital status)\b/gi],
  // Citizenship and place of origin. Work eligibility is lawful and is not matched.
  ['Citizenship or origin', /\b(?:canadian|u\.?s\.?|american) citizens?(?: only)?\b|\bcitizenship\b/gi],
  ['Citizenship or origin', /\bnative (?:english |french )?speakers?\b|\bmother tongue\b/gi],
  ['Citizenship or origin', /\bcanadian experience\b/gi],
  // Disability and health.
  ['Disability', /\b(?:able-bodied|no disabilit(?:y|ies)|in good health|perfect (?:health|vision|hearing)|physically fit)\b/gi],
  // Creed.
  ['Creed', /\b(?:christian|muslim|jewish|hindu|sikh|religion|religious)\b/gi],
  // Asking for a photograph invites judgements on race, colour, age and sex.
  ['Appearance', /\b(?:photograph|photo|headshot)\b/gi],
];

/** The JD cut into sentences and bullets; a PDF's line breaks inside a sentence are joined. */
export function sentences(jd: string): string[] {
  return jd
    .replace(/\r/g, '')
    .split(/\n\s*[••\-*]\s+|\n{2,}|\n(?=[A-Z][^\n]{0,60}\n)/)
    .flatMap((block) => block.replace(/\s*\n\s*/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/))
    .map((s) => s.replace(/^[••\-*]\s*/, '').trim())
    .filter(Boolean);
}

/** Every sentence of the JD with protected-ground wording, in order, with its grounds and matched words. */
export function protectedGroundWording(jd: string | null): BiasFinding[] {
  if (!jd?.trim()) return [];
  const out: BiasFinding[] = [];
  for (const sentence of sentences(jd)) {
    const grounds = new Set<Ground>();
    const terms = new Set<string>();
    for (const [ground, pattern] of PATTERNS) {
      for (const m of sentence.matchAll(pattern)) {
        grounds.add(ground);
        terms.add(m[0]);
      }
    }
    if (grounds.size) out.push({ sentence, grounds: [...grounds], terms: [...terms] });
  }
  return out;
}

/** True when a criterion flagged discriminatory points at this sentence (its source quote starts or sits in it). */
export function coveredBy(finding: BiasFinding, quotes: (string | null)[]): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const sentence = norm(finding.sentence);
  return quotes.some((q) => {
    const quote = q ? norm(q).replace(/[.…]+$/, '') : '';
    return quote.length >= 8 && (sentence.includes(quote) || quote.includes(sentence));
  });
}
