import { parentPort, workerData } from 'node:worker_threads';
import { analyserPage } from './extraction.ts';

// Fil séparé : une page piégée peut bloquer ce fil, pas l'application. lecture.ts l'arrête au bout de 10 secondes.
parentPort!.postMessage(analyserPage(workerData as string));
