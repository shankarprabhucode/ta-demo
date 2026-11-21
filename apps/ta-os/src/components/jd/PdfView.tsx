import { Body1, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useRef, useState } from 'react';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  pages: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' },
  page: { width: '100%', boxShadow: '0 1px 3px rgba(0,0,0,0.15)', border: `1px solid ${C.border}`, backgroundColor: '#FFFFFF' },
});

/**
 * A PDF drawn page by page into canvases with pdf.js, so it shows as it was uploaded. Canvases, not an iframe or a
 * blob URL: the Power Apps player frames the app and its content policy can refuse both. pdf.js runs on the page
 * (./pdf.ts), not in a separate worker file the player would not serve.
 */
export function PdfView({ bytes, title }: { bytes: Uint8Array; title: string }) {
  const styles = useStyles();
  const holder = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ pages: number | null; error: string | null }>({ pages: null, error: null });

  useEffect(() => {
    let cancelled = false;
    const host = holder.current;
    (async () => {
      const { pdfjs } = await import('./pdf');
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      if (cancelled || !host) return;
      host.replaceChildren();
      const width = host.clientWidth || 860;
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        const ratio = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: (width / base.width) * ratio });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.className = styles.page;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${title}, page ${n} of ${doc.numPages}`);
        host.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      }
      if (!cancelled) setState({ pages: doc.numPages, error: null });
    })().catch((e: unknown) => !cancelled && setState({ pages: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [bytes, title, styles.page]);

  return (
    <>
      {state.pages === null && !state.error && <Spinner size="small" label="Opening the PDF" />}
      {state.error && <Body1 role="alert">The PDF could not be shown here ({state.error}). Download it to read it.</Body1>}
      <div ref={holder} className={styles.pages} />
    </>
  );
}
