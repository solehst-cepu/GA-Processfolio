import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary title="Terjadi Gangguan pada Aplikasi">
    <App />
  </ErrorBoundary>,
);
