import * as pdfjs from 'pdfjs-dist';
import * as worker from 'pdfjs-dist/build/pdf.worker.min.mjs';

// pdf.js runs its worker code on the page when it finds it here, instead of fetching pdf.worker.min.mjs: the Power
// Apps player serves the app's .js chunks but not a separate .mjs file. Loaded only with the PDF view.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;

export { pdfjs };
