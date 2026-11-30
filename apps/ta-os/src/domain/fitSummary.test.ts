import { describe, expect, it } from 'vitest';
import { bandChip, fitSummary } from './fitSummary';

const e = (criterion: string, mustHave: boolean, verdict: 'Met' | 'Partly met' | 'Unclear' | null, quoteVerified = verdict !== 'Unclear' && verdict !== null) => ({
  criterionId: criterion, criterion, mustHave, verdict, quote: quoteVerified ? 'a quote' : null, quoteVerified, rationale: null,
});

describe('The fit summary of one candidate', () => {
  const evidence = [e('Kubernetes in production', true, 'Met'), e('Terraform', true, 'Partly met'), e('On-call experience', true, 'Unclear'), e('Go services', false, 'Met'), e('Public speaking', false, 'Unclear')];

  it('says the band the kernel sorted them into, in the kernel\'s own words', () => {
    const fit = fitSummary(evidence, 'Unclear', 'Unclear: at least one must-have unclear')!;
    expect(fit.band).toBe('Unclear');
    expect(fit.meaning).toBe('At least one must-have unclear.');
  });

  it('counts must-haves and nice-to-haves apart, with one mark per criterion in the order they were checked', () => {
    const fit = fitSummary(evidence, 'Unclear', null)!;
    expect(fit.rows.map((r) => [r.label, r.detail, r.marks])).toEqual([
      ['Must-haves', '1 of 3 met · 1 partly · 1 unclear', ['met', 'partly', 'unclear']],
      ['Nice-to-haves', '1 of 2 met · 1 unclear', ['met', 'unclear']],
      ['Quotes found in the resume', '3 of 3 quotes', ['met', 'met', 'met']],
    ]);
  });

  it('names what to check with the candidate, must-haves first, and nothing when all is met', () => {
    expect(fitSummary(evidence, 'Unclear', null)!.toCheck).toEqual(['Terraform (partly met)', 'On-call experience (unclear)', 'Public speaking (unclear, nice to have)']);
    expect(fitSummary([e('Kubernetes in production', true, 'Met')], 'Strong evidence', null)!.toCheck).toEqual([]);
  });

  it('falls back to a plain meaning when the kernel gave no reason, and leaves the nice-to-have row out when there are none', () => {
    const fit = fitSummary([e('Kubernetes in production', true, 'Met')], 'Strong evidence', null)!;
    expect(fit.meaning).toBe('Every must-have is met, each with a quote found in the resume.');
    expect(fit.rows.map((r) => r.label)).toEqual(['Must-haves', 'Quotes found in the resume']);
  });

  it('counts a quote that was not found in the resume', () => {
    const fit = fitSummary([e('Kubernetes in production', true, 'Unclear', false), { ...e('Terraform', true, 'Unclear', false), quote: 'made up' }], 'Needs review', 'Needs review: a must-have quote failed verification')!;
    expect(fit.rows.at(-1)).toMatchObject({ detail: '0 of 1 quotes', marks: ['unclear'] });
  });

  it('is nothing before the match has run, or for a candidate a person has already moved on', () => {
    expect(fitSummary([], 'Unscreened', null)).toBeNull();
    expect(fitSummary(evidence, 'Interview', null)!.band).toBeNull();
  });

  it('never holds a number that grades the candidate, a letter grade, or advice to move them', () => {
    const text = JSON.stringify(fitSummary(evidence, 'Mixed', null));
    expect(text).not.toMatch(/score|rank|grade|recommend|%|should/i);
  });

  it('gives each band its chip', () => {
    expect(bandChip('Strong evidence')).toEqual({ kind: 'met', text: 'Strong evidence' });
    expect(bandChip('Mixed')).toEqual({ kind: 'partly', text: 'Mixed' });
    expect(bandChip('Unclear')).toEqual({ kind: 'unclear', text: 'Unclear' });
    expect(bandChip('Needs review')).toEqual({ kind: 'partly', text: 'Needs review' });
    expect(bandChip('Interview')).toBeNull();
    expect(bandChip(null)).toBeNull();
  });
});
