import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { createFakeData } from './data/fake.ts';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: null, candidateId: null }} />
    </FluentProvider>
  </StrictMode>,
);
