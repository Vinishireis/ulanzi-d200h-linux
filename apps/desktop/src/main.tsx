import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { isHosted, SiteGate } from './site';
import { I18nProvider } from './i18n';
import './styles.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 2000, retry: 1, refetchInterval: 5000 } } });
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider><QueryClientProvider client={queryClient}>{isHosted ? <SiteGate /> : <App />}</QueryClientProvider></I18nProvider></React.StrictMode>);
