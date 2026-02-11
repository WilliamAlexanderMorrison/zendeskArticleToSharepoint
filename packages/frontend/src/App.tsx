/**
 * Main App component for the Zendesk to SharePoint migration frontend
 */

import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { MigrationPage } from './pages/MigrationPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import './App.css';

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Zendesk to SharePoint Migration</h1>
        <p>Migrate knowledge base articles from Zendesk to SharePoint</p>
      </header>

      <main className="app-main">
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<MigrationPage />} />
            <Route path="/migration" element={<MigrationPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </main>

      <footer className="app-footer">
        <p>
          Zendesk to SharePoint Migration Tool v{import.meta.env.VITE_APP_VERSION || '1.0.0'}
        </p>
      </footer>
    </div>
  );
}

function NotFound() {
  return (
    <div className="not-found">
      <h2>Page Not Found</h2>
      <p>The page you're looking for doesn't exist.</p>
      <a href="/">Go back to home</a>
    </div>
  );
}

export default App;