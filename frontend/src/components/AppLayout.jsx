import { useEffect, useState } from "react";
import { Menu, Search, Sun, Moon } from "lucide-react";
import Sidebar from "./Sidebar.jsx";
import CommandPalette from "./CommandPalette.jsx";
import NotificationBell from "./NotificationBell.jsx";
import { useTheme } from "../context/ThemeContext";

const AppLayout = ({ children }) => {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const openHandler = () => setPaletteOpen(true);
    window.addEventListener("open-command-palette", openHandler);
    return () => window.removeEventListener("open-command-palette", openHandler);
  }, []);

  return (
    <div className="app-shell">
      {mobileMenu && <div className="sidebar-backdrop" onClick={() => setMobileMenu(false)} />}
      <Sidebar
        openMobile={mobileMenu}
        onCloseMobile={() => setMobileMenu(false)}
        onOpenPalette={() => {
          setMobileMenu(false);
          setPaletteOpen(true);
        }}
      />

      <div className="app-content-wrap">
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              className="topbar-menu-btn"
              onClick={() => setMobileMenu(true)}
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>
            <button className="topbar-cmd-pill" onClick={() => setPaletteOpen(true)}>
              <Search size={14} />
              <span>Command Palette</span>
              <kbd>Ctrl+K</kbd>
            </button>
          </div>

          <div className="topbar-right">
            <button
              className="topbar-icon-btn"
              onClick={toggleTheme}
              title={`Switch to ${theme === "light" ? "Dark" : "Light"} mode`}
            >
              {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
            </button>
            <NotificationBell />
          </div>
        </header>

        <main className="app-main">{children}</main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
};

export default AppLayout;
