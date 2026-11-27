import { Combobox, Option } from '@fluentui/react-components';
import { useState } from 'react';

/** How many names the list shows at once; an environment can hold thousands of users, so the rest are reached by typing. */
const SHOWN = 50;

/**
 * Choose one person by typing part of the name. The list narrows as the person types and never renders more than SHOWN
 * names, so it stays usable where the environment holds the whole directory.
 */
export function PersonCombobox({
  label,
  people,
  value,
  onChange,
  className,
}: {
  label: string;
  people: { id: string; name: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
  className?: string;
}) {
  // What is being typed; null when the box shows the chosen person.
  const [query, setQuery] = useState<string | null>(null);
  const chosen = people.find((p) => p.id === value)?.name ?? '';
  const q = query?.trim().toLowerCase() ?? '';
  const matches = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  const shown = matches.slice(0, SHOWN);
  return (
    <Combobox
      className={className}
      aria-label={label}
      placeholder="Type a name"
      value={query ?? chosen}
      selectedOptions={value ? [value] : []}
      onChange={(e) => setQuery(e.target.value)}
      onBlur={() => setQuery(null)}
      onOptionSelect={(_, d) => {
        setQuery(null);
        if (d.optionValue) onChange(d.optionValue);
      }}
    >
      {shown.map((p) => (
        <Option key={p.id} value={p.id}>
          {p.name}
        </Option>
      ))}
      {matches.length === 0 && (
        <Option key="none" value="" disabled>
          No one matches
        </Option>
      )}
      {matches.length > shown.length && (
        <Option key="more" value="" disabled>
          {`${matches.length - shown.length} more: type more of the name`}
        </Option>
      )}
    </Combobox>
  );
}
