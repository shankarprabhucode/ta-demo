import { getContext } from '@microsoft/power-apps/app';
import { FluentProvider } from '@fluentui/react-components';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { type LaunchParams } from './App.tsx';
import { createDataverseData } from './data/dataverse.ts';
import { createFakeData } from './data/fake.ts';
import type { TaOsData } from './data/types.ts';
import { placeKey, readPlace, sessionStore } from './domain/place.ts';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './index.css';
import { taTheme } from './theme.ts';

// `VITE_FAKE_DATA=1 npm run dev` shows synthetic data in a plain browser; inside Power Apps the app reads Dataverse.
// `VITE_FAKE_DATA=demo` shows the same data dressed for a demonstration (data/demo.ts).
const demo = import.meta.env.VITE_FAKE_DATA === 'demo';
const fake = demo || import.meta.env.VITE_FAKE_DATA === '1';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids from the URL are ignored unless they are GUIDs, so a broken link opens the requisition picker. */
function id(value: string | undefined): string | null {
  return value && GUID.test(value) ? value : null;
}

async function launchParams(): Promise<LaunchParams> {
  const { app } = fake ? { app: { queryParams: {} as Record<string, string>, dataverseOrgUrl: undefined } } : await getContext();
  const q = app.queryParams;
  const reqId = id(q.reqId);
  const key = placeKey(q);
  // A refresh reopens the same link: come back to where the person was, not where the link points.
  const place = readPlace(sessionStore(), key) ?? {
    reqId,
    applicationId: reqId ? id(q.applicationId) : null,
    scorecardId: reqId ? id(q.scorecardId) : null,
    page: q.page ?? null,
  };
  return { ...place, placeKey: key, orgUrl: app.dataverseOrgUrl ?? null };
}

// The demo data is loaded only when asked for, so it is not part of the app that ships.
const source: Promise<TaOsData> = demo ? import('./data/demo.ts').then((m) => m.createDemoData()) : Promise.resolve(fake ? createFakeData() : createDataverseData());

void Promise.all([launchParams(), source]).then(([launch, data]) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <FluentProvider theme={taTheme}>
        <App data={data} launch={launch} />
      </FluentProvider>
    </StrictMode>,
  ),
);
