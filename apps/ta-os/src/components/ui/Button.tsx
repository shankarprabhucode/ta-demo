import { Button as FluentButton, makeStyles, mergeClasses, type ButtonProps } from '@fluentui/react-components';
import { T } from '../../tokens';

const useStyles = makeStyles({
  button: { minHeight: T.size.control, padding: '0 16px', borderRadius: T.radius.control, fontWeight: 600, fontSize: T.type.body.size, whiteSpace: 'nowrap' },
  compact: { minHeight: T.size.compactControl, padding: '0 12px' },
});

/**
 * The app's button: secondary (white with a border) by default, primary (the accent) with `appearance="primary"`.
 * One primary per view. At least 44 px tall so it is easy to hit; `compact` (36 px) is for rows and cards.
 */
export function Button({ compact, className, ...props }: ButtonProps & { compact?: boolean }) {
  const styles = useStyles();
  return <FluentButton {...props} className={mergeClasses(styles.button, compact && styles.compact, className)} />;
}
