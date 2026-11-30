import type { HomeData } from '../../data/types';
import type { BoardApplication } from '../../domain/board';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip, PriorityChip, VerdictChip } from '../ui/Chip';
import { BackLink, PageHead } from '../ui/PageHead';
import { fitSummary } from '../../domain/fitSummary';
import { FitSummaryCard } from './FitSummaryCard';
import { useTask } from './taskStyles';

/**
 * Why the AI matched a candidate the way it did (design S): per criterion, the evidence rule, what the resume shows
 * (the quote ta_Screen verified) and the verdict. It sorts; it moves and rejects nobody. Verdicts are not changed here:
 * a person's view goes into the reason for their own decision.
 */
export function EvidencePage({ code, home, screened, onBack, onOpenResume }: { code: string; home: HomeData; screened: BoardApplication | null; onBack: () => void; onOpenResume: () => void }) {
  const task = useTask();
  const evidence = [...(screened?.evidence ?? [])].sort((a, b) => Number(b.mustHave) - Number(a.mustHave));
  const must = evidence.filter((e) => e.mustHave);
  const count = (v: string) => must.filter((e) => e.verdict === v).length;
  const fit = screened ? fitSummary(screened.evidence, screened.queue, screened.triageReason) : null;
  const summary = [[count('Met'), 'met'], [count('Partly met'), 'partly'], [count('Unclear'), 'unclear']].filter(([n]) => (n as number) > 0).map(([n, w]) => `${n} ${w}`).join(', ');
  return (
    <div className={task.root} role="region" aria-label={`AI match evidence for ${code}`}>
      <BackLink to={`Candidate ${code}`} onClick={onBack} />
      <PageHead
        title={`Why the AI matched ${code} this way`}
        sub={[`${home.requisition.code} ${home.requisition.name}`, home.criteria ? `criteria v${home.criteria.version}${home.criteria.status === 'Locked' ? ' (locked)' : ''}` : null, screened?.evidenceVersionName, summary]
          .filter(Boolean)
          .join(' · ')}
      >
        <Button onClick={onOpenResume}>Open resume</Button>
      </PageHead>
      <div className={task.note}>
        The AI compares the resume with each criterion&apos;s evidence rule. It sorts; it does not move or reject anyone. “Unclear” means the resume neither shows nor rules it out.
        {screened?.triageReason ? ` How it sorted this candidate: ${screened.triageReason}` : ''}
      </div>
      {fit && <FitSummaryCard code={code} fit={fit} />}
      {evidence.length === 0 && (
        <Card padded className={task.stack} label="No evidence yet">
          <p className={task.text}>The AI match has not run for this resume yet. Run it from the pipeline once the criteria are locked.</p>
        </Card>
      )}
      {evidence.map((e) => (
        <Card key={e.criterionId ?? e.criterion} padded className={task.stack} label={e.criterion}>
          <div className={task.row} style={{ borderTop: 'none', paddingTop: 0 }}>
            <h2 className={task.h3}>{e.criterion}</h2>
            <span className={task.chips}>
              <PriorityChip mustHave={e.mustHave} size="small" />
              <VerdictChip verdict={e.verdict} />
            </span>
          </div>
          <div className={task.columns}>
            <div className={task.half}>
              <p className={task.label}>Evidence rule</p>
              <p className={task.text}>{e.evidenceRule || 'No evidence rule on this criterion.'}</p>
            </div>
            <div className={task.half}>
              <p className={task.label}>What the resume shows</p>
              {e.quote ? <blockquote className={task.quote}>“{e.quote}”</blockquote> : <p className={task.text}>Nothing in the resume matched.</p>}
              {e.quote &&
                (e.quoteVerified ? (
                  <Chip kind="met" size="small">
                    Quote found in the resume
                  </Chip>
                ) : (
                  <Chip kind="partly" size="small">
                    Quote not found in the resume, so the verdict is Unclear
                  </Chip>
                ))}
            </div>
          </div>
          {e.rationale && (
            <p className={task.text}>
              <span className={task.strong}>Verdict:</span> {e.rationale}
            </p>
          )}
        </Card>
      ))}
      <p className={task.text}>Nice-to-have criteria are matched the same way. Quotes come from the redacted resume, which is the only text the AI reads.</p>
    </div>
  );
}
