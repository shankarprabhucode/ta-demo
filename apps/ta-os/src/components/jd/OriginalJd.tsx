import { Body1, Button, Caption1, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowDownload16Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { JdVersionRow, TaOsData } from '../../data/types';
import { C } from '../ui/colors';
import { PdfView } from './PdfView';

const useStyles = makeStyles({
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  name: { flex: 1, minWidth: 0, fontWeight: tokens.fontWeightSemibold },
  muted: { color: C.muted },
  // Pasted text as it was typed: its own line breaks and spacing, nothing parsed into headings.
  text: { margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'inherit', fontSize: '15px', lineHeight: '24px', color: C.text },
});

const isPdf = (name: string) => /\.pdf$/i.test(name);

/**
 * The job description as it came in: an uploaded PDF shown as the PDF, any other file offered for download with the
 * text read from it, and pasted text exactly as typed.
 */
export function OriginalJd({ data, jd }: { data: TaOsData; jd: JdVersionRow }) {
  const styles = useStyles();
  const [file, setFile] = useState<{ id: string; bytes: Uint8Array | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!jd.fileName) return;
    let cancelled = false;
    data
      .downloadJdFile(jd.id)
      .then((bytes) => !cancelled && setFile({ id: jd.id, bytes, error: null }))
      .catch((e: unknown) => !cancelled && setFile({ id: jd.id, bytes: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, jd.id, jd.fileName]);

  if (!jd.fileName) return <pre className={styles.text}>{jd.text}</pre>;

  const loaded = file?.id === jd.id ? file : null;
  const download = () => {
    if (!loaded?.bytes) return;
    const url = URL.createObjectURL(new Blob([loaded.bytes.slice()], { type: isPdf(jd.fileName!) ? 'application/pdf' : 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = jd.fileName!;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <>
      <div className={styles.head}>
        <span className={styles.name}>{jd.fileName}</span>
        <Button size="small" appearance="secondary" icon={<ArrowDownload16Regular />} disabled={!loaded?.bytes} onClick={download}>
          Download
        </Button>
      </div>
      {!jd.text.trim() && <Caption1 className={styles.muted}>Text recognition is still reading this file; Extract criteria starts when it has.</Caption1>}
      {!loaded ? (
        <Spinner size="small" label="Loading the file" />
      ) : loaded.error ? (
        <Body1 role="alert">The file could not be loaded: {loaded.error}</Body1>
      ) : !loaded.bytes ? (
        <pre className={styles.text}>{jd.text}</pre>
      ) : isPdf(jd.fileName) ? (
        <PdfView bytes={loaded.bytes} title={jd.fileName} />
      ) : (
        <>
          <Caption1 className={styles.muted}>This file type cannot be shown here; download it to see it as it was. The text read from it:</Caption1>
          <pre className={styles.text}>{jd.text}</pre>
        </>
      )}
    </>
  );
}
