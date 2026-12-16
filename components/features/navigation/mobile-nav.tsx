"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  HamburgerMenuIcon,
  Cross2Icon,
  LayersIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  SunIcon,
  DesktopIcon,
  FontSizeIcon,
  CaretDownIcon,
  CaretUpIcon,
  BookmarkIcon,
} from "@radix-ui/react-icons";
import { NavTree } from "./nav-tree";
import { NavFavoritesSection } from "./nav-favorites-section";
import { NavPage } from "@/types";
import { FavoriteFolder, FavoriteItem } from "@/types/favorites";
import { useNavigation } from "@/hooks/use-navigation";
import { useFavorites } from "@/hooks/use-favorites";
import { cn } from "@/lib/utils";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { Logo } from "@/components/shared/logo";

interface MobileNavProps {
  tree: NavPage[];
  linkPrefix?: string;
  isAdmin?: boolean;
  onOpenFolderModal?: (folder?: FavoriteFolder) => void;
  onOpenNoteModal?: (itemId: string, currentTitle: string, currentNote?: string) => void;
  onContextMenuFolder?: (e: React.MouseEvent, folder: FavoriteFolder) => void;
  onContextMenuFavItem?: (e: React.MouseEvent, item: FavoriteItem) => void;
  onAddPage?: (parentId: string) => void;
  onEditPage?: (pageId: string, currentTitle: string) => void;
  onDeletePage?: (pageId: string) => void;
}

type ThemeMode = "light" | "dark" | "system";
type FontSizeMode = "sm" | "md" | "lg";
type MobileTab = "tree" | "favorites";

const THEME_STORAGE_KEY = "lambdaidx-theme";
const FONT_SIZE_STORAGE_KEY = "lambdaidx-font-size";
const PREFS_EVENT = "lambdaidx-prefs-change";

function subscribeToPrefs(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(PREFS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PREFS_EVENT, callback);
  };
}

function getThemeSnapshot(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
}

function getFontSizeSnapshot(): FontSizeMode {
  const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
  return saved === "sm" || saved === "lg" ? saved : "md";
}

function getSystemTheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeToDocument(mode: ThemeMode) {
  const html = document.documentElement;
  const actualTheme = mode === "system" ? getSystemTheme() : mode;
  html.dataset.theme = actualTheme;
  html.classList.toggle("dark", actualTheme === "dark");
}

function applyFontSizeToDocument(mode: FontSizeMode) {
  document.documentElement.dataset.fontSize = mode;
}

export function MobileNav({
  tree,
  linkPrefix = "/p",
  isAdmin = false,
  onOpenFolderModal = () => {},
  onOpenNoteModal = () => {},
  onContextMenuFolder = () => {},
  onContextMenuFavItem = () => {},
  onAddPage,
  onEditPage,
  onDeletePage,
}: MobileNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const theme = useSyncExternalStore<ThemeMode>(subscribeToPrefs, getThemeSnapshot, () => "dark");
  const fontSize = useSyncExternalStore<FontSizeMode>(subscribeToPrefs, getFontSizeSnapshot, () => "md");
  const [mobileTab, setMobileTab] = useState<MobileTab>("tree");
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false);
  const { toggleCommandPalette } = useNavigation();
  const { items } = useFavorites();
  const focusTrapRef = useFocusTrap<HTMLDivElement>(isOpen);

  useEffect(() => {
    applyThemeToDocument(theme);
    applyFontSizeToDocument(fontSize);

    // Listen for system theme changes when in system mode
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (theme === "system") {
        applyThemeToDocument("system");
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme, fontSize]);

  const handleThemeChange = (mode: ThemeMode) => {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    applyThemeToDocument(mode);
    window.dispatchEvent(new Event(PREFS_EVENT));
  };

  const handleFontSizeChange = (mode: FontSizeMode) => {
    localStorage.setItem(FONT_SIZE_STORAGE_KEY, mode);
    applyFontSizeToDocument(mode);
    window.dispatchEvent(new Event(PREFS_EVENT));
  };

  return (
    <div className="md:hidden select-none">
      {/* Basic Mobile Header */}
      <header className="h-16 flex items-center justify-between px-6 bg-white dark:bg-black border-b border-zinc-200 dark:border-zinc-800">
        <Logo size={24} />
        <button
          onClick={() => setIsOpen(true)}
          className="p-2 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <HamburgerMenuIcon className="w-6 h-6 text-zinc-800 dark:text-zinc-200" />
        </button>
      </header>

      {/* Drawer Overlay */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[90]"
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              ref={focusTrapRef}
              className="fixed inset-y-0 left-0 w-80 bg-white dark:bg-zinc-950 z-[100] p-6 shadow-2xl flex flex-col border-r border-zinc-200 dark:border-zinc-800"
            >
              <div className="flex items-center justify-between mb-6">
                <Logo size={28} />
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                >
                  <Cross2Icon className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    toggleCommandPalette();
                  }}
                  aria-label="Search knowledge"
                  className="flex items-center gap-2 px-3 py-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg w-full"
                >
                  <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400" />
                  <span className="text-sm text-zinc-400">Search...</span>
                </button>
              </div>

              {/* Segmented Mode Switcher Tab Bar (Public Only) */}
              {!isAdmin && (
                <div className="mb-4">
                  <div className="flex items-center p-1 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setMobileTab("tree")}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer",
                        mobileTab === "tree"
                          ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      <LayersIcon className="w-3.5 h-3.5" />
                      <span>Conocimiento</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileTab("favorites")}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer relative",
                        mobileTab === "favorites"
                          ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      )}
                    >
                      <BookmarkIcon className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                      <span>Estudio</span>
                      {items.length > 0 && (
                        <span className="px-1.5 py-0.2 text-[9px] font-bold rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300">
                          {items.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Mobile Main Content */}
              <div className="flex-1 overflow-y-auto no-scrollbar">
                {!isAdmin && mobileTab === "favorites" ? (
                  <NavFavoritesSection
                    onOpenFolderModal={onOpenFolderModal}
                    onOpenNoteModal={onOpenNoteModal}
                    onContextMenuFolder={onContextMenuFolder}
                    onContextMenuFavItem={onContextMenuFavItem}
                    onItemClick={() => setIsOpen(false)}
                  />
                ) : (
                  <div>
                    <h3 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-4">Knowledge Tree</h3>
                    <NavTree
                      items={tree}
                      linkPrefix={linkPrefix}
                      isAdmin={isAdmin}
                      onAddPage={onAddPage}
                      onEditPage={onEditPage}
                      onDeletePage={onDeletePage}
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 mt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                <button
                  onClick={() => setIsAccessibilityOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                  aria-expanded={isAccessibilityOpen}
                >
                  <span>Accessibility</span>
                  {isAccessibilityOpen ? (
                    <CaretDownIcon className="h-4 w-4" />
                  ) : (
                    <CaretUpIcon className="h-4 w-4" />
                  )}
                </button>

                {isAccessibilityOpen && (
                  <>
                    <div className="space-y-2">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">Theme</p>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          onClick={() => handleThemeChange("light")}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs font-medium transition-colors",
                            theme === "light"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          <SunIcon className="h-3.5 w-3.5" />
                          <span>White</span>
                        </button>
                        <button
                          onClick={() => handleThemeChange("dark")}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs font-medium transition-colors",
                            theme === "dark"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          <MoonIcon className="h-3.5 w-3.5" />
                          <span>Dark</span>
                        </button>
                        <button
                          onClick={() => handleThemeChange("system")}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs font-medium transition-colors",
                            theme === "system"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          <DesktopIcon className="h-3.5 w-3.5" />
                          <span>System</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">Font Size</p>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          onClick={() => handleFontSizeChange("sm")}
                          className={cn(
                            "rounded-md border px-2 py-2 text-xs font-semibold transition-colors",
                            fontSize === "sm"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          A-
                        </button>
                        <button
                          onClick={() => handleFontSizeChange("md")}
                          className={cn(
                            "rounded-md border px-2 py-2 text-xs font-semibold transition-colors",
                            fontSize === "md"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          A
                        </button>
                        <button
                          onClick={() => handleFontSizeChange("lg")}
                          className={cn(
                            "rounded-md border px-2 py-2 text-xs font-semibold transition-colors",
                            fontSize === "lg"
                              ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                              : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                          )}
                        >
                          A+
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                        <FontSizeIcon className="h-3.5 w-3.5" />
                        Global text scaling
                      </div>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
