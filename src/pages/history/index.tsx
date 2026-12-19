import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../assets/tailwind.css';
import HistoryPage from './HistoryPage';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <HistoryPage />
    </React.StrictMode>
  );
}
