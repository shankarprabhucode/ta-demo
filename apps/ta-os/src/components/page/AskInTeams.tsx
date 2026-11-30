import { Button, makeStyles } from '@fluentui/react-components';
import { Copy16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { T } from '../../tokens';

const useStyles = makeStyles({
  box: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 14px', backgroundColor: T.color.surfaceSubtle, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, fontSize: T.type.meta },
  title: { fontWeight: 600 },
  line: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  message: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', padding: '6px 10px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: '6px', overflowWrap: 'anywhere' },
  muted: { color: T.color.muted },
});

/**
 * Market research by way of Teams (ADR 0008): the message to paste to the GTAOS assistant, with a Copy button. The
 * assistant builds the query itself from the requisition; a person only names the requisition.
 */
export function AskInTeams({ code }: { code: string | null | undefined }) {
  const styles = useStyles();
  const [copied, setCopied] = useState(false);
  const message = `Fetch market data for ${code ?? 'this requisition'}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className={styles.box} role="group" aria-label="Ask in Teams">
      <div className={styles.title}>Paste this to the GTAOS assistant in Teams</div>
      <div className={styles.line}>
        <code className={styles.message}>{message}</code>
        <Button size="small" appearance="secondary" icon={<Copy16Regular />} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <div className={styles.muted}>
        It searches the web and saves what it finds. GTAOS then checks every figure against its source, and the research appears here in a few
        minutes.
      </div>
    </div>
  );
}
