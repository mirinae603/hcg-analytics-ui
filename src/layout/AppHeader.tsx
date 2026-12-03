"use client";
import { ThemeToggleButton } from "@/components/common/ThemeToggleButton";
import NotificationDropdown from "@/components/header/NotificationDropdown";
import UserDropdown from "@/components/header/UserDropdown";
import RegionFilter from "@/components/header/RegionFilter";
import BasisToggle from "@/components/header/BasisToggle";
import { useSidebar } from "@/context/SidebarContext";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useState ,useEffect,useRef} from "react";
import { parentOf } from "@/lib/nav";
import { APP_NAME, isDashboardRoute } from "@/lib/appName";

const AppHeader: React.FC = () => {
  const [isApplicationMenuOpen, setApplicationMenuOpen] = useState(false);
  const pathname = usePathname();
  // Deterministic "up one level" — always the page's logical parent (KPI → its
  // portfolio, sub-page → its domain, domain → Home), never raw browser history.
  const back = parentOf(pathname);

  const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
  const [dateTime, setDateTime] = useState(new Date());
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setDateTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatted = dateTime.toLocaleString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const handleToggle = () => {
    if (window.innerWidth >= 1024) {
      toggleSidebar();
    } else {
      toggleMobileSidebar();
    }
  };

  const toggleApplicationMenu = () => {
    setApplicationMenuOpen(!isApplicationMenuOpen);
  };
  const inputRef = useRef<HTMLInputElement>(null);

  // The one-screen overviews size themselves to the viewport below this header
  // (100svh − --app-header-h), so publish its rendered height: it changes with the breakpoint
  // and when the mobile menu opens. Measured on the <header> itself, which stays sticky.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty("--app-header-h", `${el.offsetHeight}px`);
    write();
    const ro = new ResizeObserver(write);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--app-header-h"); };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <header ref={headerRef} className="sticky top-0 flex w-full bg-white border-gray-200 z-50 dark:border-gray-800 dark:bg-gray-900 lg:border-b">
      <div className="flex flex-col items-center justify-between grow lg:flex-row lg:px-6">
        <div className="flex items-center justify-between w-full gap-2 px-3 py-3 border-b border-gray-200 dark:border-gray-800 sm:gap-4 lg:justify-normal lg:border-b-0 lg:px-0 lg:py-4">
          {/*TODO*/}
          <button
            className="items-center justify-center w-10 h-10 text-gray-500 border-gray-200 rounded-lg z-99999 dark:border-gray-800 lg:flex dark:text-gray-400 lg:h-11 lg:w-11 lg:border"
            onClick={handleToggle}
            aria-label="Toggle Sidebar"
          >
            {isMobileOpen ? (
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M6.21967 7.28131C5.92678 6.98841 5.92678 6.51354 6.21967 6.22065C6.51256 5.92775 6.98744 5.92775 7.28033 6.22065L11.999 10.9393L16.7176 6.22078C17.0105 5.92789 17.4854 5.92788 17.7782 6.22078C18.0711 6.51367 18.0711 6.98855 17.7782 7.28144L13.0597 12L17.7782 16.7186C18.0711 17.0115 18.0711 17.4863 17.7782 17.7792C17.4854 18.0721 17.0105 18.0721 16.7176 17.7792L11.999 13.0607L7.28033 17.7794C6.98744 18.0722 6.51256 18.0722 6.21967 17.7794C5.92678 17.4865 5.92678 17.0116 6.21967 16.7187L10.9384 12L6.21967 7.28131Z"
                  fill="currentColor"
                />
              </svg>
            ) : (
              <svg
                width="16"
                height="12"
                viewBox="0 0 16 12"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M0.583252 1C0.583252 0.585788 0.919038 0.25 1.33325 0.25H14.6666C15.0808 0.25 15.4166 0.585786 15.4166 1C15.4166 1.41421 15.0808 1.75 14.6666 1.75L1.33325 1.75C0.919038 1.75 0.583252 1.41422 0.583252 1ZM0.583252 11C0.583252 10.5858 0.919038 10.25 1.33325 10.25L14.6666 10.25C15.0808 10.25 15.4166 10.5858 15.4166 11C15.4166 11.4142 15.0808 11.75 14.6666 11.75L1.33325 11.75C0.919038 11.75 0.583252 11.4142 0.583252 11ZM1.33325 5.25C0.919038 5.25 0.583252 5.58579 0.583252 6C0.583252 6.41421 0.919038 6.75 1.33325 6.75L7.99992 6.75C8.41413 6.75 8.74992 6.41421 8.74992 6C8.74992 5.58579 8.41413 5.25 7.99992 5.25L1.33325 5.25Z"
                  fill="currentColor"
                />
              </svg>
            )}
            {/* Cross Icon */}
          </button>

          <Link href="/" className="lg:hidden">
            <Image
              width={154}
              height={32}
              src="/images/logo/logo.svg"
              alt={`HCG ${APP_NAME}`}
            />
          </Link>

          <button
            onClick={toggleApplicationMenu}
            className="flex items-center justify-center w-10 h-10 text-gray-700 rounded-lg z-99999 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 lg:hidden"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M5.99902 10.4951C6.82745 10.4951 7.49902 11.1667 7.49902 11.9951V12.0051C7.49902 12.8335 6.82745 13.5051 5.99902 13.5051C5.1706 13.5051 4.49902 12.8335 4.49902 12.0051V11.9951C4.49902 11.1667 5.1706 10.4951 5.99902 10.4951ZM17.999 10.4951C18.8275 10.4951 19.499 11.1667 19.499 11.9951V12.0051C19.499 12.8335 18.8275 13.5051 17.999 13.5051C17.1706 13.5051 16.499 12.8335 16.499 12.0051V11.9951C16.499 11.1667 17.1706 10.4951 17.999 10.4951ZM13.499 11.9951C13.499 11.1667 12.8275 10.4951 11.999 10.4951C11.1706 10.4951 10.499 11.1667 10.499 11.9951V12.0051C10.499 12.8335 11.1706 13.5051 11.999 13.5051C12.8275 13.5051 13.499 12.8335 13.499 12.0051V11.9951Z"
                fill="currentColor"
              />
            </svg>
          </button>
          <div className="flex items-center gap-2 2xsm:gap-3 ">
            {/* Deterministic back — always the page's logical parent, with a label so
                the user knows where it goes (KPI → its portfolio, etc.). */}
            {back && (
              <Link
                href={back.href}
                aria-label={back.label}
                title={back.label}
                className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-2.5 text-blue-900 shadow-xs ring-1 ring-inset ring-blue-100 transition-all hover:bg-blue-50 focus:outline-none focus:ring-blue-200 sm:px-3"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="hidden text-sm font-medium sm:inline">{back.label}</span>
              </Link>
            )}
            {/* The header's hospital picker, on every page but the three dashboards: each of
                those has its own Unit filter (several units, by region), so a second picker
                there would be a filter that silently disagrees with it. */}
            {!isDashboardRoute(pathname) && <RegionFilter />}
            {/* Value ↔ Quantity, beside the hospital: both choose what the pages show. The switch
                shows itself only on the pages that read it (BASIS_PAGES in BasisToggle). On a
                phone the row has no room, so it moves into the menu below. */}
            <BasisToggle className="hidden sm:block" />
            {/* <!-- Dark Mode Toggler --> */}

           {/* <NotificationDropdown />  */}
            {/* <!-- Notification Menu Area --> */}
          </div >
         
         {/* <div className="hidden lg:block">
  <div className="relative">
    <span className="absolute -translate-y-1/2 left-4 top-1/2 pointer-events-none">
      <svg
        className="fill-gray-500 dark:fill-gray-400"
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10 1.667A8.333 8.333 0 1010 18.333 8.333 8.333 0 0010 1.667zM0.833 10a9.167 9.167 0 1118.334 0A9.167 9.167 0 010.833 10zM10.417 5a0.417 0.417 0 10-0.834 0v5a0.417 0.417 0 00.241 0.38l3.333 1.667a0.417 0.417 0 10.373-0.747L10.417 9.54V5z"
        />
      </svg>
    </span>
    <div className="dark:bg-dark-900 h-11 w-auto xl:w-auto rounded-lg border border-gray-200 bg-transparent py-2.5 pl-12 pr-4 text-sm text-gray-800 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900 dark:bg-white/[0.03] dark:text-white/90 flex items-center">
      {hasMounted && (
  <div className="...">
    {formatted}
  </div>
)}
    </div>
  </div>
</div> */}

        </div>
         <div
        className={`py-0 ml-4 flex  ${
          "justify-start"
        }`}
      >
        <Link href="/">
          { (
           
              <span className="flex items-center gap-3.5 select-none">
                {/* Bidezy — the platform that built it (actual brand icon) */}
                <Image src="/images/logo/logo-icon.jpg" alt="Bidezy" width={34} height={34} className="rounded-lg shrink-0" unoptimized />
                {/* built for */}
                <span className="text-[17px] font-normal" style={{ color: "#c6cad8" }}>×</span>
                {/* HCG — real brand logo */}
                <Image src="/images/logo/hcg-logo.svg" alt="HCG — adding life to years" width={94} height={47} className="shrink-0" unoptimized />
                {/* product name */}
                <span className="hidden xl:flex items-center gap-2.5 pl-0.5">
                  <span className="w-px h-7" style={{ background: "#e5e7eb" }} />
                  {/* narrow enough that the name wraps onto two lines, as the logo's height allows */}
                  <span className="text-[12px] font-semibold leading-[1.15] max-w-[5.5rem]" style={{ color: "#6b7280" }}>{APP_NAME}</span>
                </span>
              </span>
             
          )}
        </Link>
      </div>
        <div
          className={`${
            isApplicationMenuOpen ? "flex" : "hidden"
          } items-center justify-end w-full gap-4 px-5 py-4 lg:flex shadow-theme-md lg:px-0 lg:shadow-none`}
        >
          
          <BasisToggle className="sm:hidden" />
          <div className="pl-4">
          {/* <!-- User Area --> */}
          <UserDropdown /> 
          </div>
    
        </div>
      </div>
    </header>
  );
};

export default AppHeader;
