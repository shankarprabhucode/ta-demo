import { getContext } from '@microsoft/power-apps/app';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { type LaunchParams } from './App.tsx';
import { createDataverseData } from './data/dataverse.ts';
import { createFakeData } from './data/fake.ts';
import type { TaOsData } from './data/types.ts';
import './index.css';

// `VITE_FAKE_DATA=1 npm run dev` shows synthetic data in a plain browser; inside Power Apps the app reads Dataverse.
const fake = import.meta.env.VITE_FAKE_DATA === '1';

async function launchParams(): Promise<LaunchParams> {
  if (fake) return { reqId: null, candidateId: null };
  const { app } = await getContext();
  return { reqId: app.queryParams.reqId ?? null, candidateId: app.queryParams.candidateId ?? null, orgUrl: app.dataverseOrgUrl ?? null };
}

const data: TaOsData = fake ? createFakeData() : createDataverseData();

void launchParams().then((launch) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <FluentProvider theme={webLightTheme}>
        <App data={data} launch={launch} />
      </FluentProvider>
    </StrictMode>,
  ),
);
