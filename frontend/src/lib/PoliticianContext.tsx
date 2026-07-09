import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getPoliticians, type Politician } from "./api";

const SELECTED_KEY = "loka-selected-politician";

interface Ctx {
  politicians: Politician[];
  selected: Politician | null;
  setSelectedId: (id: number) => void;
  loading: boolean;
  error: string | null;
  /** Re-fetch the list (after onboarding creates a workspace). */
  refresh: () => void;
}

const PoliticianCtx = createContext<Ctx>({
  politicians: [],
  selected: null,
  setSelectedId: () => {},
  loading: true,
  error: null,
  refresh: () => {},
});

function readStoredId(): number | null {
  try {
    const raw = localStorage.getItem(SELECTED_KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

export function PoliticianProvider({ children }: { children: ReactNode }) {
  const [politicians, setPoliticians] = useState<Politician[]>([]);
  const [selectedId, setSelectedIdState] = useState<number | null>(readStoredId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const setSelectedId = useCallback((id: number) => {
    setSelectedIdState(id);
    try {
      localStorage.setItem(SELECTED_KEY, String(id));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getPoliticians()
      .then((ps) => {
        if (!alive) return;
        setPoliticians(ps);
        setError(null);
        // Honor the persisted choice when it still exists; else pick the first.
        setSelectedIdState((current) => {
          if (current != null && ps.some((p) => p.id === current)) return current;
          return ps.length ? ps[ps.length - 1].id : null;
        });
      })
      .catch((e) => alive && setError(String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [version]);

  const selected = politicians.find((p) => p.id === selectedId) ?? null;

  return (
    <PoliticianCtx.Provider
      value={{ politicians, selected, setSelectedId, loading, error, refresh }}
    >
      {children}
    </PoliticianCtx.Provider>
  );
}

export const usePolitician = () => useContext(PoliticianCtx);
