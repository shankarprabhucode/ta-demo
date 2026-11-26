import { Field, Textarea, makeStyles, mergeClasses } from '@fluentui/react-components';
import { useId, useState, type ReactNode } from 'react';
import { T } from '../../tokens';
import { Button } from './Button';

const useStyles = makeStyles({
  fieldset: { border: 0, margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '12px' },
  legend: { padding: 0, marginBottom: '12px', fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted },
  options: { display: 'flex', flexWrap: 'wrap', gap: '10px' },
  option: {
    flex: '1 1 170px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    padding: '14px 16px',
    border: `1px solid ${T.color.inputBorder}`,
    borderRadius: T.radius.control,
    backgroundColor: T.color.surface,
    cursor: 'pointer',
    ':focus-within': { outline: `2px solid ${T.color.accent}`, outlineOffset: '1px' },
  },
  optionOn: { border: `1px solid ${T.color.accent}`, backgroundColor: T.color.accentPanel },
  radio: { width: '16px', height: '16px', margin: '3px 0 0', accentColor: T.color.accent, flexShrink: 0 },
  optionText: { display: 'flex', flexDirection: 'column', gap: '2px' },
  optionLabel: { fontWeight: 600 },
  optionDetail: { fontSize: T.type.meta, color: T.color.muted },
  note: { padding: '12px 16px', borderRadius: T.radius.control, backgroundColor: T.color.accentPanel, fontSize: T.type.meta },
  error: { color: T.color.status.red.text, fontSize: T.type.meta },
  foot: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' },
  aside: { fontSize: T.type.meta, color: T.color.muted },
  buttons: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginLeft: 'auto' },
});

export interface DecisionOption<V extends string> {
  value: V;
  label: string;
  /** One line under the label: what choosing it does. */
  detail?: string;
}

/**
 * A person's decision: the options as tiles, a required reason, and a note that it is logged with their name. The AI
 * never fills this in. Recording without a choice or a reason says which is missing instead of doing nothing.
 */
export function DecisionForm<V extends string>({
  legend,
  options,
  reasonLabel = 'Reason',
  reasonMissing = 'Give a reason. It is logged with your name.',
  reasonPlaceholder = 'Reason (required). It is written to the activity log with your name.',
  note,
  aside,
  submitLabel,
  laterLabel,
  busy,
  error,
  onSubmit,
  onLater,
}: {
  /** The fieldset's name, shown in capitals: "Your call", "Outcome". */
  legend: string;
  options: DecisionOption<V>[];
  /** The text box's label; "Reason" unless it is something else that is required, such as an interviewer's feedback. */
  reasonLabel?: string;
  reasonMissing?: string;
  reasonPlaceholder?: string;
  /** What recording does, in a sentence. */
  note?: ReactNode;
  /** A line beside the buttons, such as who is next in the queue. */
  aside?: ReactNode;
  submitLabel: string;
  laterLabel?: string;
  busy?: boolean;
  /** Why the last try was refused (the kernel's or the flow's words). */
  error?: string | null;
  onSubmit: (value: V, reason: string) => void;
  onLater?: () => void;
}) {
  const styles = useStyles();
  const name = useId();
  const [value, setValue] = useState<V | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const noChoice = tried && !value;
  const noReason = tried && !reason.trim();
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((o) => (
          <label key={o.value} className={mergeClasses(styles.option, value === o.value && styles.optionOn)}>
            <input className={styles.radio} type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => setValue(o.value)} />
            <span className={styles.optionText}>
              <span className={styles.optionLabel}>{o.label}</span>
              {o.detail && <span className={styles.optionDetail}>{o.detail}</span>}
            </span>
          </label>
        ))}
      </div>
      {noChoice && (
        <span role="alert" className={styles.error}>
          Choose one of the options first.
        </span>
      )}
      <Field label={reasonLabel} required validationMessage={noReason ? reasonMissing : undefined}>
        <Textarea value={reason} placeholder={reasonPlaceholder} rows={3} resize="vertical" maxLength={2000} onChange={(_, d) => setReason(d.value)} />
      </Field>
      {note && <div className={styles.note}>{note}</div>}
      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
      <div className={styles.foot}>
        {aside && <span className={styles.aside}>{aside}</span>}
        <div className={styles.buttons}>
          {onLater && (
            <Button disabled={busy} onClick={onLater}>
              {laterLabel ?? 'Decide later'}
            </Button>
          )}
          <Button
            appearance="primary"
            disabled={busy}
            onClick={() => {
              setTried(true);
              if (value && reason.trim()) onSubmit(value, reason.trim());
            }}
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </fieldset>
  );
}
