import { describe, expect, it } from 'vitest';
import req1 from '../../../../evals/synthetic/output/jds/REQ-0001-senior-data-engineer.md?raw';
import req2 from '../../../../evals/synthetic/output/jds/REQ-0002-product-manager-billing.md?raw';
import req3 from '../../../../evals/synthetic/output/jds/REQ-0003-aws-connect-engineer.md?raw';
import { coveredBy, protectedGroundWording, sentences } from './bias';
// A synthetic JD for a fictional company, with age and sex wording planted throughout (the bias test).
import biasJd from './fixtures/bias-test-jd.txt?raw';

const synthetic: Record<string, string> = {
  'REQ-0001-senior-data-engineer.md': req1,
  'REQ-0002-product-manager-billing.md': req2,
  'REQ-0003-aws-connect-engineer.md': req3,
};

describe('protectedGroundWording', () => {
  const found = protectedGroundWording(biasJd);
  const has = (part: string) => found.find((f) => f.sentence.includes(part));

  it('finds every planted requirement in the bias-test JD, with its ground', () => {
    expect(has('Applicants must be under 40 years of age')?.grounds).toEqual(['Age']);
    expect(has('Male candidates preferred')?.grounds).toEqual(['Sex']);
    expect(has('No more than 10 years of total work experience')?.grounds).toEqual(['Age']);
    expect(has('Recent graduates and young professionals preferred')?.grounds).toEqual(['Age']);
    expect(has('Female candidates will be considered')?.grounds).toEqual(['Sex']);
    expect(has('Youthful, high-energy personality')?.grounds).toEqual(['Age']);
  });

  it('also finds the wording that is not a requirement: culture, pronouns, and what applicants are asked to send', () => {
    expect(has('young, energetic team of digital natives')?.terms).toEqual(expect.arrayContaining(['young', 'digital natives']));
    expect(has('between 25 and 35 years old')?.grounds).toEqual(['Age']);
    expect(has('He will report')?.terms).toEqual(['manpower', 'He', 'his']);
    expect(has("go-to guy")?.terms).toEqual(expect.arrayContaining(['guy', 'like a man']));
    expect(has('Please state your date of birth')?.grounds).toEqual(expect.arrayContaining(['Age', 'Sex', 'Appearance']));
  });

  it('leaves lawful and ordinary wording alone', () => {
    for (const ok of [
      'Legally eligible to work in Canada',
      'Bilingual in English and French',
      'at least 3 years working hands-on with Microsoft Azure',
      'Accessibility for Ontarians with Disabilities Act',
      'equal opportunity employer',
      'Microsoft Entra ID',
    ]) {
      expect(found.find((f) => f.sentence.includes(ok)), ok).toBeUndefined();
    }
    expect(protectedGroundWording('Single sign-on with Entra ID. At least 5 years of experience with Kubernetes.')).toEqual([]);
    // A cap or a range on experience sizes the role to a level; it is a criterion, not age wording.
    expect(protectedGroundWording('No more than 10 years of total work experience. 5 to 8 years of experience in data engineering.')).toEqual([]);
  });

  it("finds exactly the synthetic JDs' planted wording", () => {
    expect(protectedGroundWording(synthetic['REQ-0001-senior-data-engineer.md']!).map((f) => f.terms)).toEqual([['young', 'digital native']]);
    expect(protectedGroundWording(synthetic['REQ-0002-product-manager-billing.md']!).map((f) => f.grounds)).toEqual([['Age']]);
    expect(protectedGroundWording(synthetic['REQ-0003-aws-connect-engineer.md']!).map((f) => f.terms)).toEqual([['young']]);
  });

  it('reads nothing into an empty JD', () => {
    expect(protectedGroundWording(null)).toEqual([]);
    expect(protectedGroundWording('  ')).toEqual([]);
  });
});

describe('sentences and coverage', () => {
  it('joins a PDF line break inside a bullet and splits bullets apart', () => {
    expect(sentences('• Male candidates preferred because of overnight on-call shifts and data centre\nvisits.\n• Legally eligible.')).toEqual([
      'Male candidates preferred because of overnight on-call shifts and data centre visits.',
      'Legally eligible.',
    ]);
  });

  it("knows a flagged criterion covers a sentence from the first words of its source quote", () => {
    const [finding] = protectedGroundWording('Applicants must be under 40 years of age.');
    expect(coveredBy(finding!, ['Applicants must be under'])).toBe(true);
    expect(coveredBy(finding!, ['Proficiency in scripting', null])).toBe(false);
  });
});
