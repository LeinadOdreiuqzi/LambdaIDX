"use client";

import React, { useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useNavigation } from "@/hooks/use-navigation";
import { NavSidebar } from "@/components/features/navigation/nav-sidebar";
import { MobileNav } from "@/components/features/navigation/mobile-nav";
import { CommandPalette } from "@/components/shared/command-palette";
import { IndustrialOverlay } from "@/components/shared/industrial-overlay";
import { NavPage } from "@/types";
import { motion, AnimatePresence } from "framer-motion";
import { ViewVerticalIcon } from "@radix-ui/react-icons";

import { FavoritesProvider, useFavorites } from "@/hooks/use-favorites";
import { FavoritesContextMenu } from "@/components/features/navigation/favorites-context-menu";
import { FolderModal, ResearchNoteModal } from "@/components/features/navigation/favorites-dialogs";
import { ContextMenuState, FavoriteFolder } from "@/types/favorites";
import { PublicFooter } from "@/components/shared/public-footer";

interface PublicClientLayoutProps {
  children: React.ReactNode;
  tree: NavPage[];
}

function InnerPublicLayout({ children, tree }: PublicClientLayoutProps) {
  const { isSidebarOpen, setIsSidebarOpen, toggleSidebar } = useNavigation();
  const pathname = usePathname();

  // Context Menu State
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
    type: "canvas",
  });

  // Modals State
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [folderToEdit, setFolderToEdit] = useState<FavoriteFolder | null>(null);

  const [noteModalState, setNoteModalState] = useState<{
    isOpen: boolean;
    itemId: string | null;
    itemTitle: string;
    note?: string;
  }>({
    isOpen: false,
    itemId: null,
    itemTitle: "",
  });

  const { toggleFavorite } = useFavorites();

  // Auto-collapse sidebar on root landing page for full-width layout
  React.useEffect(() => {
    if (pathname === "/") {
      const saved = localStorage.getItem("lambdaidx-sidebar");
      if (saved === null) {
        setIsSidebarOpen(false);
      }
    }
  }, [pathname, setIsSidebarOpen]);

  // Global Keyboard Shortcut: Ctrl + Shift + S or Cmd + Shift + S to bookmark page
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "S" || e.key === "s")) {
        e.preventDefault();
        const currentTitle = document.title || pathname;
        const slug = pathname.split("/").filter(Boolean).pop() || "";
        toggleFavorite({ title: currentTitle, path: pathname, slug });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pathname, toggleFavorite]);

  const handleOpenFolderModal = useCallback((folder?: FavoriteFolder) => {
    setFolderToEdit(folder || null);
    setIsFolderModalOpen(true);
  }, []);

  const handleOpenNoteModal = useCallback((itemId: string, itemTitle: string, currentNote?: string) => {
    setNoteModalState({
      isOpen: true,
      itemId,
      itemTitle,
      note: currentNote,
    });
  }, []);

  return (
    <div className="relative flex min-h-screen bg-white dark:bg-black">
      <IndustrialOverlay />

      {/* Sidebar - Desktop (Contains Study Workspace section) */}
      <NavSidebar
        tree={tree}
        onOpenFolderModal={handleOpenFolderModal}
        onOpenNoteModal={handleOpenNoteModal}
        onContextMenuFolder={(e, folder) => {
          setContextMenu({
            isOpen: true,
            x: e.clientX,
            y: e.clientY,
            type: "folder",
            targetFolder: folder,
          });
        }}
        onContextMenuFavItem={(e, item) => {
          setContextMenu({
            isOpen: true,
            x: e.clientX,
            y: e.clientY,
            type: "item",
            targetItem: item,
          });
        }}
      />

      {/* Navigation - Mobile */}
      <div className="fixed top-0 left-0 right-0 z-40 md:hidden">
        <MobileNav
          tree={tree}
          onOpenFolderModal={handleOpenFolderModal}
          onOpenNoteModal={handleOpenNoteModal}
          onContextMenuFolder={(e, folder) => {
            setContextMenu({
              isOpen: true,
              x: e.clientX,
              y: e.clientY,
              type: "folder",
              targetFolder: folder,
            });
          }}
          onContextMenuFavItem={(e, item) => {
            setContextMenu({
              isOpen: true,
              x: e.clientX,
              y: e.clientY,
              type: "item",
              targetItem: item,
            });
          }}
        />
      </div>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out">
        {/* Top Floating Actions (Desktop Only when sidebar is closed) */}
        {!isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="fixed top-4 left-4 z-50 hidden md:block"
          >
            <button
              onClick={toggleSidebar}
              className="p-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <ViewVerticalIcon className="w-5 h-5 text-zinc-500" />
            </button>
          </motion.div>
        )}

        <div className="flex-1 pt-16 md:pt-0 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: "linear" }}
              className="w-full flex-1"
            >
              {children}
            </motion.div>
          </AnimatePresence>

          {pathname !== "/" && <PublicFooter />}
        </div>
      </main>

      <CommandPalette tree={tree} />

      {/* Right-click Context Menu */}
      <FavoritesContextMenu
        state={contextMenu}
        onClose={() => setContextMenu((prev) => ({ ...prev, isOpen: false }))}
        onOpenFolderModal={handleOpenFolderModal}
        onOpenNoteModal={handleOpenNoteModal}
      />

      {/* Custom Dialogs */}
      <FolderModal
        isOpen={isFolderModalOpen}
        onClose={() => setIsFolderModalOpen(false)}
        folderToEdit={folderToEdit}
      />

      <ResearchNoteModal
        isOpen={noteModalState.isOpen}
        onClose={() => setNoteModalState((prev) => ({ ...prev, isOpen: false }))}
        itemId={noteModalState.itemId}
        itemTitle={noteModalState.itemTitle}
        initialNote={noteModalState.note}
      />
    </div>
  );
}

export function PublicClientLayout({ children, tree }: PublicClientLayoutProps) {
  return (
    <FavoritesProvider>
      <InnerPublicLayout tree={tree}>{children}</InnerPublicLayout>
    </FavoritesProvider>
  );
}
