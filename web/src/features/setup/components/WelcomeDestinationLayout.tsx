import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import './WelcomeDestinationLayout.css';

const WelcomeDestinationSaved = createContext<() => void>(() => {});

export function useMarkWelcomeDestinationSaved() {
  return useContext(WelcomeDestinationSaved);
}

export function WelcomeDestinationLayout({ title, children }: { title?: string; children: ReactNode }) {
  const [savedTitle, setSavedTitle] = useState<string>();
  const markSaved = useCallback(() => setSavedTitle(title), [title]);
  return <WelcomeDestinationSaved.Provider value={markSaved}>
    {title && <header className="welcome-return-bar">
      <span>首次引导 · {title}</span>
      <Link className="welcome-return-link" to="/welcome" data-saved={savedTitle === title}>
        返回引导<ArrowRight size={15} aria-hidden="true" />
      </Link>
    </header>}
    {children}
  </WelcomeDestinationSaved.Provider>;
}
