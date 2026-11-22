import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowDownload16Regular, Eye16Regular, EyeOff16Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { ResumeView, TaOsData } from '../../data/types';
import { formatWhen } from '../../domain/format';
import { PdfView } from '../jd/PdfView';
import { SectionCard } from '../page/Page';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 0 },
  muted: { color: C.muted },
  text: { margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'inherit', fontSize: '15px', lineHeight: '24px', color: C.text },
});

const isPdf = (name: string) => /\.pdf$/i.test(name);

type Original = { bytes: Uint8Array | null; error: string | null } | 'loading' | null;

/**
 * The candidate's resume: the redacted text by default, which is what screening and the interview kit read. The
 * original, with personal data, opens on request, and each opening is logged on the activity as Access.
 */
export function ResumeTab({
  data,
  requisitionId,
  applicationId,
  actorId,
  code,
  reloadKey,
}: {
  data: TaOsData;
  requisitionId: string;
  applicationId: string;
  actorId: string | null;
  code: string;
  reloadKey: number;
}) {
  const styles = useStyles();
  const key = `${applicationId}:${reloadKey}`;
  // Keyed by application and reload, so a stale answer or an opened original never shows on another candidate.
  const [resume, setResume] = useState<{ key: string; view: ResumeView | null; error: string | null } | null>(null);
  const [original, setOriginal] = useState<{ key: string; state: Original } | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadResume(applicationId)
      .then((view) => !cancelled && setResume({ key, view, error: null }))
      .catch((e: unknown) => !cancelled && setResume({ key, view: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, applicationId, key]);

  if (resume?.key !== key) return <Spinner size="small" label="Loading the resume" />;
  if (resume.error)
    return (
      <MessageBar intent="error">
        <MessageBarBody>The resume could not be loaded: {resume.error}</MessageBarBody>
      </MessageBar>
    );
  const view = resume.view;
  if (!view)
    return (
      <SectionCard title="Resume">
        <Body1>{code} has no resume on this requisition yet. Upload one from the page header.</Body1>
      </SectionCard>
    );

  const shown: Original = original?.key === key ? original.state : null;
  const showOriginal = async () => {
    setOriginal({ key, state: 'loading' });
    try {
      // Logged before the file is read: an opening that fails is still an access attempt.
      await data.logResumeView(requisitionId, applicationId, actorId);
      setOriginal({ key, state: { bytes: await data.downloadResumeFile(view.id), error: null } });
    } catch (e) {
      setOriginal({ key, state: { bytes: null, error: e instanceof Error ? e.message : String(e) } });
    }
  };
  const download = (bytes: Uint8Array, name: string) => {
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type: isPdf(name) ? 'application/pdf' : 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const opened = shown && shown !== 'loading' ? shown : null;

  return (
    <>
      <SectionCard title="Redacted resume">
        <div className={styles.head}>
          <Caption1 className={`${styles.grow} ${styles.muted}`}>
            Names, contact details and other personal data are replaced with placeholders. This is the only text screening and the interview kit read.
            {view.createdAt ? ` Uploaded ${formatWhen(view.createdAt)}.` : ''}
          </Caption1>
        </div>
        {view.redactedText?.trim() ? (
          <pre className={styles.text}>{view.redactedText}</pre>
        ) : (
          <Body1 className={styles.muted}>
            {view.parseStatus === 'Failed'
              ? 'The resume could not be read. Upload it again, or check the back office.'
              : 'The resume is still being read and redacted.'}
          </Body1>
        )}
      </SectionCard>

      {view.fileName && (
        <SectionCard title="Original resume">
          <div className={styles.head}>
            <span className={styles.grow}>{view.fileName}</span>
            {opened?.bytes && (
              <Button size="small" appearance="secondary" icon={<ArrowDownload16Regular />} onClick={() => download(opened.bytes!, view.fileName!)}>
                Download
              </Button>
            )}
            {shown ? (
              <Button size="small" appearance="secondary" icon={<EyeOff16Regular />} disabled={shown === 'loading'} onClick={() => setOriginal(null)}>
                Hide original
              </Button>
            ) : (
              <Button size="small" appearance="primary" icon={<Eye16Regular />} onClick={() => void showOriginal()}>
                Show original
              </Button>
            )}
          </div>
          <Caption1 className={styles.muted}>
            It holds the candidate's personal data. Each time it is opened, who opened it is recorded on the activity.
          </Caption1>
          {shown === 'loading' ? (
            <Spinner size="small" label="Loading the file" />
          ) : opened?.error ? (
            <Body1 role="alert">The file could not be loaded: {opened.error}</Body1>
          ) : opened && !opened.bytes ? (
            <Body1 className={styles.muted}>The file is not available.</Body1>
          ) : opened?.bytes && isPdf(view.fileName) ? (
            <PdfView bytes={opened.bytes} title={view.fileName} />
          ) : opened?.bytes ? (
            <Caption1 className={styles.muted}>This file type cannot be shown here; download it to see it.</Caption1>
          ) : null}
        </SectionCard>
      )}
    </>
  );
}
