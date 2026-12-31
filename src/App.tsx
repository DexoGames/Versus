import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Invites } from "./account/Invites";
import { currentVisit } from "./account/party";
import { GAMES_DATA } from "./data/games";
import { titleFor } from "./data/pages";
import { HubPage } from "./pages/hub/HubPage";
import { GridlockPage } from "./pages/gridlock/GridlockPage";
import { SpelloutPage } from "./pages/spellout/SpelloutPage";
import { StatsPage } from "./pages/stats/StatsPage";
import { UndercutPage } from "./pages/undercut/UndercutPage";

/** Route → accent theme class (each game recolours the shared chrome). */
function themeFor(pathname: string): string {
  if (pathname.startsWith("/gridlock")) return "theme-gridlock";
  if (pathname.startsWith("/spellout")) return "theme-spellout";
  if (pathname.startsWith("/undercut")) return "theme-undercut";
  return "";
}

export function App() {
  const location = useLocation();
  useEffect(() => {
    document.title = titleFor(location.pathname);
  }, [location.pathname]);
  return (
    <div id="pageWrapper" className={`page-wrapper ${themeFor(location.pathname)}`}>
      <Routes key={currentVisit()}>
        <Route path="/" element={<HubPage />} />
        <Route path="/gridlock" element={<GridlockPage />} />
        <Route path="/spellout" element={<SpelloutPage />} />
        <Route path="/undercut" element={<UndercutPage />} />
        <Route path="/stats" element={<StatsPage />} />
        {/* invites have their own address so that their link preview can say so */}
        {GAMES_DATA.map((g) => (
          <Route key={g.id} path={`/join${g.route}`} element={<Navigate to={g.route + location.search} replace />} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Invites />
    </div>
  );
}
