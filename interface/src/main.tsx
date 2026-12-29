import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Secours } from './Secours.tsx';
import './style.css';

createRoot(document.getElementById('racine')!).render(<StrictMode><Secours><App /></Secours></StrictMode>);
