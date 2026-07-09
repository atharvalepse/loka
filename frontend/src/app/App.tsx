import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { CommandPalette, useCommandPalette } from "../layout/CommandPalette";
import { Sidebar } from "../layout/Sidebar";
import { TopBar } from "../layout/TopBar";
import { FiltersProvider } from "../lib/FiltersContext";
import { PoliticianProvider, usePolitician } from "../lib/PoliticianContext";
import { ThemeProvider } from "../lib/ThemeContext";
import { ToastProvider } from "../lib/toast";

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { open, setOpen } = useCommandPalette();
  const [navOpen, setNavOpen] = useState(false);
  const { politicians, loading } = usePolitician();

  // Start each page at the top on navigation.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // First run: no workspace yet → send the user straight into onboarding.
  useEffect(() => {
    if (!loading && politicians.length === 0) {
      navigate("/welcome", { replace: true });
    }
  }, [loading, politicians.length, navigate]);

  return (
    <div className="flex min-h-screen">
      <Sidebar mobileOpen={navOpen} onClose={() => setNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col px-4 pb-10 lg:px-8">
        <TopBar onOpenCommand={() => setOpen(true)} onOpenNav={() => setNavOpen(true)} />
        <main className="min-w-0 flex-1 pt-4">
          <div key={location.pathname} className="mx-auto max-w-[1240px] animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette open={open} setOpen={setOpen} />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <PoliticianProvider>
          <FiltersProvider>
            <Shell />
          </FiltersProvider>
        </PoliticianProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
