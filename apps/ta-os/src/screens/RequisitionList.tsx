import {
  Badge,
  Body1,
  Caption1,
  Input,
  Link,
  MessageBar,
  MessageBarBody,
  Spinner,
  Tab,
  TabList,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  Tooltip,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Search20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import type { TaOsData } from '../data/types';
import { filterRows, listRows, type ListFilter, type RequisitionListRow } from '../domain/requisitions';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  search: { minWidth: '280px' },
  cell: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, padding: `${tokens.spacingVerticalXS} 0` },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function RequisitionList({ data, reloadKey, onOpen }: { data: TaOsData; reloadKey: number; onOpen: (id: string) => void }) {
  const styles = useStyles();
  const [rows, setRows] = useState<RequisitionListRow[] | null>(null);
  const [filter, setFilter] = useState<ListFilter>('Open');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((homes) => !cancelled && setRows(listRows(homes)))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey]);

  const shown = useMemo(() => (rows ? filterRows(rows, filter, search) : []), [rows, filter, search]);

  return (
    <div className={styles.root}>
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.bar}>
        <TabList selectedValue={filter} onTabSelect={(_, d) => setFilter(d.value as ListFilter)} aria-label="Show">
          <Tab value="Open">Open</Tab>
          <Tab value="All">All</Tab>
          <Tab value="Closed">Closed</Tab>
        </TabList>
        <Input
          className={styles.search}
          contentBefore={<Search20Regular aria-hidden />}
          placeholder="Search code or role"
          aria-label="Search requisitions"
          value={search}
          onChange={(_, d) => setSearch(d.value)}
        />
      </div>
      {!rows && !error ? (
        <Spinner label="Loading requisitions" />
      ) : rows && rows.length === 0 ? (
        <Body1>No requisitions yet. Ask the TA OS agent in Teams for a new requisition, or add one in the back office.</Body1>
      ) : shown.length === 0 ? (
        <Body1 className={styles.muted}>No requisitions match.</Body1>
      ) : (
        <Table aria-label="Requisitions" size="small">
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Requisition</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>People</TableHeaderCell>
              <TableHeaderCell>Candidates</TableHeaderCell>
              <TableHeaderCell>Waiting on people</TableHeaderCell>
              <TableHeaderCell>Opened</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className={styles.cell}>
                    <Link onClick={() => onOpen(r.id)}>
                      {r.code} {r.name}
                    </Link>
                    {r.levelLocation && <Caption1 className={styles.muted}>{r.levelLocation}</Caption1>}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge appearance={r.status === 'Closed' ? 'outline' : 'tint'} color={r.status === 'Closed' ? 'subtle' : 'brand'}>
                    {r.status ?? 'Not opened'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className={styles.cell}>
                    <Caption1>Hiring manager {r.hiringManager ?? 'not set'}</Caption1>
                    <Caption1 className={styles.muted}>Recruiter {r.recruiter ?? 'not set'}</Caption1>
                  </div>
                </TableCell>
                <TableCell>
                  <Text>{r.candidates}</Text>
                  {r.inInterview > 0 && <Caption1 className={styles.muted}> · {r.inInterview} in interview</Caption1>}
                </TableCell>
                <TableCell>
                  {r.waiting.length === 0 ? (
                    <Caption1 className={styles.muted}>Nothing</Caption1>
                  ) : (
                    <Tooltip content={r.waiting.map((w) => `${w.text} (${w.person})`).join('\n')} relationship="description">
                      <Badge appearance="tint" color="warning">
                        {r.waiting.length === 1 ? '1 decision' : `${r.waiting.length} decisions`}
                      </Badge>
                    </Tooltip>
                  )}
                  {r.waiting[0] && <Caption1 className={styles.muted}> {r.waiting[0].text}</Caption1>}
                </TableCell>
                <TableCell>
                  <Caption1>{r.openedAt ? formatTime(r.openedAt) : '—'}</Caption1>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
