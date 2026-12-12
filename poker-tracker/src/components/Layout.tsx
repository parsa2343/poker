import React from "react";
import { NavLink } from "react-router-dom";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const [installPrompt, setInstallPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);

  React.useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <NavLink to="/" className="brand" id="nav-brand">
            <span className="brand-mark" aria-hidden="true">♠</span>
            <span className="brand-text">Poker Ledger</span>
          </NavLink>

          <nav className="nav-links" aria-label="Main navigation">
            <NavLink
              to="/"
              end
              id="nav-overview"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              Performance
            </NavLink>
            <NavLink
              to="/calculator"
              id="nav-calculator"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              Settle Up
            </NavLink>
            <NavLink
              to="/new"
              id="nav-new-game"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              + New Game
            </NavLink>
            <NavLink
              to="/leaderboard"
              id="nav-leaderboard"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              Leaderboards
            </NavLink>
            <NavLink
              to="/history"
              id="nav-history"
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              History
            </NavLink>
            {installPrompt && (
              <button
                type="button"
                id="pwa-install-btn"
                className="btn btn-primary btn-sm"
                onClick={handleInstall}
                style={{ marginLeft: 6 }}
              >
                Install App
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="app-main">{children}</main>
    </div>
  );
}
