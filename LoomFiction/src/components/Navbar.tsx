import { useLayoutEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { IconMenu } from './icons';
import { useExplorerOpen } from '../hooks/explorerOpenStore';
import { explorerRouteInfo } from './explorer/explorerRoutes';
import { NAV_ITEMS, isNavActive, type NavKey } from './navItems';
import { ThemeToggle } from './themes/ThemeToggle';

interface NavbarProps {
  collapsed?: boolean;
}

const SELVEDGE = 'h-px bg-gradient-to-r from-transparent via-amber-600/50 to-transparent';

export function Navbar({ collapsed = false }: NavbarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [isExplorerOpen, setIsExplorerOpen] = useExplorerOpen();
  const hasExplorer = explorerRouteInfo(pathname).available;

  const active = Object.fromEntries(
    NAV_ITEMS.map((item) => [item.key, isNavActive(item.key, pathname)]),
  ) as Record<NavKey, boolean>;

  const desktopRef = useRef<HTMLElement>(null);
  const mobileTopRef = useRef<HTMLElement>(null);
  const mobileBottomRef = useRef<HTMLElement>(null);


  useLayoutEffect(() => {
    const root = document.documentElement;
    const height = (element: HTMLElement | null) => element?.getBoundingClientRect().height ?? 0;

    const measure = () => {
      root.style.setProperty('--nav-top', `${Math.round(height(desktopRef.current) + height(mobileTopRef.current))}px`);
      root.style.setProperty('--nav-bottom', `${Math.round(height(mobileBottomRef.current))}px`);
    };

    measure();
    const observer = new ResizeObserver(measure);
    for (const ref of [desktopRef, mobileTopRef, mobileBottomRef]) {
      if (ref.current) observer.observe(ref.current);
    }
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--nav-top');
      root.style.removeProperty('--nav-bottom');
    };
  }, [collapsed]);

  const ExplorerToggle = hasExplorer ? (
    <button
      type="button"
      onClick={() => setIsExplorerOpen(!isExplorerOpen)}
      aria-pressed={isExplorerOpen}
      aria-label={isExplorerOpen ? "Fermer l'explorateur" : "Ouvrir l'explorateur"}
      title={isExplorerOpen ? "Fermer l'explorateur" : "Ouvrir l'explorateur"}
      className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition ${
        isExplorerOpen
          ? 'border-amber-700 bg-amber-900/70 text-amber-100'
          : 'border-transparent text-amber-200/70 hover:bg-amber-950/60 hover:text-amber-100'
      }`}
    >
      <IconMenu size={20} strokeWidth={1.8} aria-hidden="true" />
    </button>
  ) : null;

  const Logo = (
    <button
      type="button"
      onClick={() => navigate('/books')}
      className="group flex min-w-0 cursor-pointer items-center gap-3"
      aria-label="LoomFiction, retour à la bibliothèque"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-800 font-display text-lg font-bold text-amber-50 shadow-sm transition group-hover:bg-amber-700">
        L
      </span>
      <span className="truncate font-display text-lg font-bold tracking-tight text-amber-100 transition group-hover:text-amber-50 sm:text-xl">
        LoomFiction
      </span>
    </button>
  );

  const columns = { gridTemplateColumns: `repeat(${NAV_ITEMS.length}, minmax(0, 1fr))` };

  return (
    <>
      {/* DESKTOP / TABLETTE : NAVIGATION EN HAUT */}
      <header
        ref={desktopRef}
        className={`${collapsed ? 'hidden' : 'hidden sm:block'} sticky top-0 z-50 bg-[#1c1411] shadow-md`}
      >
        <nav aria-label="Navigation principale" className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6">
          <div className="flex min-w-0 items-center gap-2">
            {Logo}
          </div>

          <ul className="flex items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.Icon;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => navigate(item.path)}
                    aria-current={active[item.key] ? 'page' : undefined}
                    className={`relative flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 font-serif text-sm font-medium transition ${
                      active[item.key]
                        ? 'border-amber-700 bg-amber-900/70 text-amber-100'
                        : 'border-transparent bg-transparent text-amber-200/60 hover:bg-amber-950/60 hover:text-amber-100'
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
                    {item.label}
                    {active[item.key] && (
                      <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="ml-auto flex items-center gap-2">
           {ExplorerToggle}
           <ThemeToggle />
            
          </div>
        </nav>
        <div aria-hidden="true" className={SELVEDGE} />
      </header>

      {/* MOBILE : BANDEAU SUPÉRIEUR */}
      <header ref={mobileTopRef} className="sticky top-0 z-40 bg-[#1c1411] shadow-md sm:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            {Logo}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {ExplorerToggle}
            <ThemeToggle />
          </div>
        </div>
        <div aria-hidden="true" className={SELVEDGE} />
      </header>

      {/* MOBILE : NAVIGATION FIXE EN BAS */}
      <nav
        ref={mobileBottomRef}
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-amber-900/40 bg-[#1c1411]/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_12px_rgba(0,0,0,0.25)] backdrop-blur sm:hidden"
      >
        <ul className="grid" style={columns}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            return (
              <li key={item.key} className="min-w-0">
                <button
                  type="button"
                  onClick={() => navigate(item.path)}
                  aria-current={active[item.key] ? 'page' : undefined}
                  title={item.label}
                  className={`relative flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 px-0.5 transition ${
                    active[item.key] ? 'text-amber-100' : 'text-amber-200/50 active:text-amber-100'
                  }`}
                >
                  {active[item.key] && (
                    <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-b bg-amber-500" />
                  )}
                  <Icon size={22} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate font-sans text-[10px] leading-none">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}