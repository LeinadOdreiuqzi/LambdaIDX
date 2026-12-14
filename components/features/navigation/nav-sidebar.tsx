"use client";

import React, { useEffect, useState, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MagnifyingGlassIcon,
  ViewVerticalIcon,
  LayersIcon,
  MoonIcon,
  SunIcon,
  DesktopIcon,
  FontSizeIcon,
  CaretUpIcon,
  CaretDownIcon,
  PlusIcon,
  BookmarkIcon,
  UploadIcon,
} from "@radix-ui/react-icons";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useNavigation } from "@/hooks/use-navigation";
import { useFavorites } from "@/hooks/use-favorites";
import { NavTree } from "./nav-tree";
import { NavFavoritesSection } from "./nav-favorites-section";
import { PageActionDialogs, type PageActionDialogHandle } from "./page-action-dialogs";
import { ImportTreeDialog, type ImportTreeDialogHandle } from "./import-tree-dialog";
import { NavPage } from "@/types";
import { FavoriteFolder, FavoriteItem } from "@/types/favorites";
import { Logo } from "@/components/shared/logo";

interface NavSidebarProps {
  tree: NavPage[];
  linkPrefix?: string;
  isAdmin?: boolean;
  onOpenFolderModal?: (folder?: FavoriteFolder) => void;
  onOpenNoteModal?: (itemId: string, currentTitle: string, currentNote?: string) => void;
  onContextMenuFolder?: (e: React.MouseEvent, folder: FavoriteFolder) => void;
  onContextMenuFavItem?: (e: React.MouseEvent, item: FavoriteItem) => void;
}

type ThemeMode = "light" | "dark" | "system";
type FontSizeMode = "sm" | "md" | "lg";
type SidebarTab = "tree" | "favorites";

const THEME_STORAGE_KEY = "lambdaidx-theme";
const FONT_SIZE_STORAGE_KEY = "lambdaidx-font-size";
const PREFS_EVENT = "lambdaidx-prefs-change";

function subscribePrefs(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(PREFS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PREFS_EVENT, callback);
  };
}

function getStoredTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
}

function getStoredFontSize(): FontSizeMode {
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

export function NavSidebar({
  tree,
  linkPrefix = "/p",
  isAdmin = false,
  onOpenFolderModal = () => {},
  onOpenNoteModal = () => {},
  onContextMenuFolder = () => {},
  onContextMenuFavItem = () => {},
}: NavSidebarProps) {
  const { isSidebarOpen, toggleSidebar, toggleCommandPalette } = useNavigation();
  const { items } = useFavorites();
  const router = useRouter();
  const theme = useSyncExternalStore<ThemeMode>(subscribePrefs, getStoredTheme, () => "dark");
  const fontSize = useSyncExternalStore<FontSizeMode>(subscribePrefs, getStoredFontSize, () => "md");
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("tree");
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false);
  const dialogRef = useRef<PageActionDialogHandle>(null);
  const importDialogRef = useRef<ImportTreeDialogHandle>(null);
  const [, setRefreshTrigger] = useState(0);

  useEffect(() => {
    applyThemeToDocument(theme);
    applyFontSizeToDocument(fontSize);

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
    <motion.aside
      initial={false}
      animate={{ 
        width: isSidebarOpen ? 320 : 0, 
        opacity: isSidebarOpen ? 1 : 0
      }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className={cn(
        "hidden md:flex flex-col sticky top-0 h-screen bg-white border-r border-zinc-200 dark:bg-black dark:border-zinc-800 overflow-hidden shrink-0"
      )}
    >
      <div className="flex flex-col h-full w-full">
        {/* Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-transparent">
          <Link href="/" className="hover:opacity-80 transition-opacity">
            <Logo size={28} />
          </Link>
          <button
            onClick={toggleSidebar}
            className="p-1.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ViewVerticalIcon className="w-4 h-4 text-zinc-500" />
          </button>
        </div>

        {/* Search Bar Placeholder */}
        <div className="px-4 pt-4 pb-2">
          <button
            type="button"
            onClick={toggleCommandPalette}
            aria-label="Search knowledge"
            className={cn(
              "flex items-center gap-2 px-3 py-2 border rounded-lg group cursor-pointer transition-colors w-full",
              theme === "light"
                ? "bg-[#eef2f7] border-slate-200 hover:border-slate-300"
                : "bg-zinc-900 border-zinc-800 hover:border-zinc-600"
            )}
          >
            <MagnifyingGlassIcon className={cn("w-4 h-4 transition-colors", theme === "light" ? "text-slate-500" : "text-zinc-400")} />
            <span
              className={cn(
                "text-sm transition-colors",
                theme === "light"
                  ? "text-slate-500 group-hover:text-slate-700"
                  : "text-zinc-400 group-hover:text-zinc-300"
              )}
            >
              Search knowledge...
            </span>
            <span
              className={cn(
                "ml-auto text-[10px] px-1 rounded font-mono transition-colors",
                theme === "light"
                  ? "text-slate-500 border border-slate-200"
                  : "text-zinc-400 border border-zinc-800"
              )}
            >
              ⌘K
            </span>
          </button>
        </div>

        {/* Segmented Mode Switcher Tab Bar (Public Only) */}
        {!isAdmin && (
          <div className="px-4 pb-2">
            <div className="flex items-center p-1 bg-zinc-100 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSidebarTab("tree")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer",
                  sidebarTab === "tree"
                    ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                )}
              >
                <LayersIcon className="w-3.5 h-3.5" />
                <span>Conocimiento</span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("favorites")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer relative",
                  sidebarTab === "favorites"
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

        {/* Scrollable Main Sidebar Content */}
        <div className="flex-1 overflow-y-auto px-4 py-2 custom-scrollbar flex flex-col">
          {!isAdmin && sidebarTab === "favorites" ? (
            /* Study Workspace Mode (Public Readers Only) */
            <NavFavoritesSection
              onOpenFolderModal={onOpenFolderModal}
              onOpenNoteModal={onOpenNoteModal}
              onContextMenuFolder={onContextMenuFolder}
              onContextMenuFavItem={onContextMenuFavItem}
            />
          ) : (
            /* Knowledge Tree Mode */
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2 px-2">
                <h3 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Knowledge Tree</h3>
                {isAdmin && (
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => importDialogRef.current?.openImportDialog("")}
                      className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-md text-zinc-400 hover:text-black dark:hover:text-white transition-colors"
                      title="Import JSON tree"
                    >
                      <UploadIcon className="w-3.5 h-3.5" />
                    </button>
                    <button 
                      onClick={() => dialogRef.current?.openAddDialog("")}
                      className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-md text-zinc-400 hover:text-black dark:hover:text-white transition-colors"
                      title="Create new root science"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <NavTree 
                items={tree} 
                linkPrefix={linkPrefix} 
                isAdmin={isAdmin}
                onAddPage={(parentId) => dialogRef.current?.openAddDialog(parentId)}
                onEditPage={(pageId, currentTitle) => dialogRef.current?.openEditDialog(pageId, currentTitle)}
                onDeletePage={(pageId) => dialogRef.current?.openDeleteDialog(pageId)}
              />
            </div>
          )}

          {/* Accessibility Settings */}
          <div className="p-4 border-t border-zinc-100 dark:border-zinc-900 space-y-4 mt-auto">
            <div className="px-2">
              <button
                onClick={() => setIsAccessibilityOpen((prev) => !prev)}
                className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-500 dark:hover:text-zinc-300 transition-colors"
                aria-expanded={isAccessibilityOpen}
              >
                <span>Accessibility</span>
                {isAccessibilityOpen ? (
                  <CaretDownIcon className="h-3.5 w-3.5" />
                ) : (
                  <CaretUpIcon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {isAccessibilityOpen && (
              <>
                <div className="space-y-2">
                  <p className="px-2 text-[10px] font-medium uppercase tracking-wider text-zinc-500">Theme</p>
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
                  <p className="px-2 text-[10px] font-medium uppercase tracking-wider text-zinc-500">Font Size</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleFontSizeChange("sm")}
                      className={cn(
                        "rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors",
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
                        "rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors",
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
                        "rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors",
                        fontSize === "lg"
                          ? "border-zinc-400 bg-zinc-100 text-zinc-700 dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-200"
                          : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700"
                      )}
                    >
                      A+
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 px-2 text-[10px] text-zinc-400">
                    <FontSizeIcon className="h-3.5 w-3.5" />
                    Global text scaling
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      
      {/* Page Action Dialogs */}
      <PageActionDialogs 
        ref={dialogRef}
        onPageAdded={() => {
          router.refresh();
          setRefreshTrigger(prev => prev + 1);
        }}
        onPageUpdated={() => {
          router.refresh();
          setRefreshTrigger(prev => prev + 1);
        }}
        onPageDeleted={() => {
          router.refresh();
          setRefreshTrigger(prev => prev + 1);
        }}
      />

      {isAdmin && (
        <ImportTreeDialog
          ref={importDialogRef}
          tree={tree}
          onImported={() => {
            router.refresh();
            setRefreshTrigger(prev => prev + 1);
          }}
        />
      )}
    </motion.aside>
  );
}
