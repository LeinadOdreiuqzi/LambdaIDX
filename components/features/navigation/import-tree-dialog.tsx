"use client";

import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircledIcon,
  Cross2Icon,
  ExclamationTriangleIcon,
  FileTextIcon,
  ReloadIcon,
  UploadIcon,
} from "@radix-ui/react-icons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { NavPage } from "@/types";
import type { ImportTreeNodeInput } from "@/lib/validation";

export interface ImportTreeDialogHandle {
  openImportDialog: (defaultParentId?: string) => void;
}

interface ImportTreeDialogProps {
  tree: NavPage[];
  onImported?: () => void;
}

interface ParsedTreeSummary {
  nodes: ImportTreeNodeInput[];
  totalNodes: number;
  maxDepth: number;
  rootTitles: string[];
}

function flattenTreeOptions(
  nodes: NavPage[],
  depth = 0
): Array<{ id: string; label: string }> {
  const result: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    const prefix = depth > 0 ? `${"— ".repeat(depth)}` : "";
    result.push({ id: node.id, label: `${prefix}${node.title}` });
    if (node.children && node.children.length > 0) {
      result.push(...flattenTreeOptions(node.children, depth + 1));
    }
  }
  return result;
}

function parseAndValidateTreeJson(rawText: string): {
  summary: ParsedTreeSummary | null;
  error: string | null;
} {
  if (!rawText.trim()) {
    return { summary: null, error: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { summary: null, error: "El texto no es un JSON válido." };
  }

  const rootArray: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object"
      ? [parsed]
      : [];

  if (rootArray.length === 0) {
    return {
      summary: null,
      error: "El JSON debe ser un arreglo de nodos o un nodo raíz con 'title'.",
    };
  }

  let totalNodes = 0;
  let maxDepth = 0;

  const validateNode = (raw: unknown, depth: number): ImportTreeNodeInput => {
    if (!raw || typeof raw !== "object") {
      throw new Error("Cada nodo debe ser un objeto JSON.");
    }
    const record = raw as Record<string, unknown>;
    if (typeof record.title !== "string" || !record.title.trim()) {
      throw new Error("Todos los nodos deben tener un campo 'title' válido.");
    }

    totalNodes++;
    if (totalNodes > 2500) {
      throw new Error("El árbol excede el límite máximo de 2500 nodos por importación.");
    }
    if (depth + 1 > maxDepth) {
      maxDepth = depth + 1;
    }

    let children: ImportTreeNodeInput[] | undefined;
    if (record.children !== undefined) {
      if (!Array.isArray(record.children)) {
        throw new Error(`El campo 'children' de "${record.title}" debe ser un arreglo.`);
      }
      children = record.children.map((child) => validateNode(child, depth + 1));
    }

    const status =
      record.status === "DRAFT" ||
      record.status === "REVIEW" ||
      record.status === "PUBLISHED" ||
      record.status === "ARCHIVED"
        ? record.status
        : undefined;

    return {
      id: typeof record.id === "string" ? record.id : undefined,
      title: record.title.trim(),
      slug: typeof record.slug === "string" ? record.slug : undefined,
      sortOrder: typeof record.sortOrder === "number" ? record.sortOrder : undefined,
      status,
      children,
    };
  };

  try {
    const nodes = rootArray.map((item) => validateNode(item, 0));
    return {
      summary: {
        nodes,
        totalNodes,
        maxDepth,
        rootTitles: nodes.map((n) => n.title),
      },
      error: null,
    };
  } catch (err) {
    return {
      summary: null,
      error: err instanceof Error ? err.message : "Estructura de árbol inválida.",
    };
  }
}

export const ImportTreeDialog = React.forwardRef<
  ImportTreeDialogHandle,
  ImportTreeDialogProps
>(({ tree, onImported }, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [inputMode, setInputMode] = useState<"file" | "paste">("file");
  const [rawJson, setRawJson] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parentId, setParentId] = useState<string>("");
  const [parentSearch, setParentSearch] = useState<string>("");
  const [isParentDropdownOpen, setIsParentDropdownOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setIsMounted(true);
  }, []);

  React.useImperativeHandle(ref, () => ({
    openImportDialog: (defaultParentId = "") => {
      setParentId(defaultParentId);
      setParentSearch("");
      setIsParentDropdownOpen(false);
      setRawJson("");
      setFileName(null);
      setInputMode("file");
      setIsOpen(true);
    },
  }));

  const parentOptions = useMemo(
    () => (isOpen ? flattenTreeOptions(tree) : []),
    [tree, isOpen]
  );

  const selectedParentLabel = useMemo(() => {
    if (!parentId) return "Raíz (Tema principal)";
    const found = parentOptions.find((opt) => opt.id === parentId);
    return found ? found.label.trim() : parentId;
  }, [parentId, parentOptions]);

  const filteredParentOptions = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    const matches = q
      ? parentOptions.filter((opt) => opt.label.toLowerCase().includes(q))
      : parentOptions;
    return matches.slice(0, 50);
  }, [parentOptions, parentSearch]);

  const { summary, error: parseError } = useMemo(
    () => parseAndValidateTreeJson(rawJson),
    [rawJson]
  );

  const handleClose = () => {
    if (isSubmitting) return;
    setIsOpen(false);
    setRawJson("");
    setFileName(null);
  };

  const handleFileRead = (file: File) => {
    if (!file.name.endsWith(".json") && file.type !== "application/json") {
      toast.error("Por favor selecciona un archivo .json válido");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = typeof e.target?.result === "string" ? e.target.result : "";
      setRawJson(text);
      setFileName(file.name);
    };
    reader.onerror = () => {
      toast.error("No se pudo leer el archivo");
    };
    reader.readAsText(file, "utf-8");
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileRead(file);
    }
  };

  const handleImport = async () => {
    if (!summary || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/pages/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: summary.nodes,
          parentId: parentId || null,
        }),
      });

      const payload = await response.json();

      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Error al importar el árbol");
      }

      toast.success(
        `Se importaron ${payload.data.importedCount} nodos al Knowledge Tree`
      );
      setIsOpen(false);
      setRawJson("");
      setFileName(null);
      onImported?.();
    } catch (error) {
      console.error("Import tree failed:", error);
      toast.error(
        error instanceof Error ? error.message : "No se pudo importar el JSON"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isMounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-4"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
              Importar Knowledge Tree (JSON)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Carga masiva de temas y subtemas en la jerarquía editorial.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-black dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
            aria-label="Cerrar"
          >
            <Cross2Icon className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center p-1 mb-4 bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs font-medium">
          <button
            type="button"
            onClick={() => setInputMode("file")}
            className={cn(
              "flex-1 py-1.5 rounded-lg transition-all",
              inputMode === "file"
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            )}
          >
            Subir archivo .json
          </button>
          <button
            type="button"
            onClick={() => setInputMode("paste")}
            className={cn(
              "flex-1 py-1.5 rounded-lg transition-all",
              inputMode === "paste"
                ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
            )}
          >
            Pegar JSON
          </button>
        </div>

        <div className="space-y-4">
          {inputMode === "file" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors",
                isDragging
                  ? "border-black dark:border-white bg-zinc-50 dark:bg-zinc-800/50"
                  : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 bg-zinc-50/50 dark:bg-zinc-950/50"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileRead(file);
                }}
              />
              <div className="p-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                <UploadIcon className="w-5 h-5" />
              </div>
              {fileName ? (
                <div className="flex items-center gap-1.5 text-sm font-medium text-zinc-900 dark:text-white">
                  <FileTextIcon className="w-4 h-4 text-emerald-500" />
                  <span>{fileName}</span>
                </div>
              ) : (
                <>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    Haz clic o arrastra tu archivo JSON aquí
                  </p>
                  <p className="text-xs text-zinc-400">
                    Compatible con el formato NavPage (ej. biologia-tree.json)
                  </p>
                </>
              )}
            </div>
          ) : (
            <div>
              <textarea
                value={rawJson}
                onChange={(e) => {
                  setRawJson(e.target.value);
                  setFileName(null);
                }}
                placeholder='[{"title": "Biología", "slug": "biologia", "children": [...]}]'
                rows={6}
                className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-hidden focus:ring-2 focus:ring-black dark:focus:ring-white text-xs font-mono text-zinc-900 dark:text-zinc-100 resize-y"
              />
            </div>
          )}

          {/* Target Parent Node (Searchable Combobox, capped at 50 visible items) */}
          <div className="relative">
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Ubicación destino en el árbol
            </label>
            <input
              type="text"
              value={isParentDropdownOpen ? parentSearch : selectedParentLabel}
              onFocus={() => {
                setParentSearch("");
                setIsParentDropdownOpen(true);
              }}
              onBlur={() => {
                setTimeout(() => setIsParentDropdownOpen(false), 150);
              }}
              onChange={(e) => {
                setParentSearch(e.target.value);
                setIsParentDropdownOpen(true);
              }}
              placeholder="Buscar nodo destino o dejar en Raíz..."
              disabled={isSubmitting}
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-hidden focus:ring-2 focus:ring-black dark:focus:ring-white text-sm text-zinc-900 dark:text-white"
            />
            {isParentDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-52 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl py-1">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setParentId("");
                    setParentSearch("");
                    setIsParentDropdownOpen(false);
                  }}
                  className={cn(
                    "w-full px-3 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors",
                    !parentId ? "font-semibold text-black dark:text-white" : "text-zinc-600 dark:text-zinc-300"
                  )}
                >
                  Raíz (Tema principal)
                </button>
                {filteredParentOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setParentId(opt.id);
                      setParentSearch("");
                      setIsParentDropdownOpen(false);
                    }}
                    className={cn(
                      "w-full px-3 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors truncate",
                      parentId === opt.id ? "font-semibold text-black dark:text-white" : "text-zinc-700 dark:text-zinc-300"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
                {filteredParentOptions.length === 0 && (
                  <p className="px-3 py-2 text-xs text-zinc-400 italic">
                    Sin coincidencias en el árbol
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Validation / Preview Box */}
          {parseError && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
              <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {summary && !parseError && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <CheckCircledIcon className="w-4 h-4" />
                  JSON válido listo para importar
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-[11px]">
                  {summary.totalNodes} nodos · {summary.maxDepth} niveles
                </span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                <span className="font-medium">Raíz:</span>{" "}
                {summary.rootTitles.slice(0, 3).join(", ")}
                {summary.rootTitles.length > 3 &&
                  ` (+${summary.rootTitles.length - 3} más)`}
              </div>
              {summary.nodes[0]?.children && summary.nodes[0].children.length > 0 && (
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 max-h-20 overflow-y-auto pl-2 border-l border-emerald-300 dark:border-emerald-800 space-y-0.5">
                  {summary.nodes[0].children.slice(0, 6).map((child, idx) => (
                    <div key={idx} className="truncate">
                      • {child.title}
                      {child.children && child.children.length > 0
                        ? ` (${child.children.length})`
                        : ""}
                    </div>
                  ))}
                  {summary.nodes[0].children.length > 6 && (
                    <div className="italic">
                      ...y {summary.nodes[0].children.length - 6} subtemas más
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={!summary || Boolean(parseError) || isSubmitting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-black dark:bg-white text-white dark:text-black hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              {isSubmitting && <ReloadIcon className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSubmitting
                  ? "Importando..."
                  : summary
                    ? `Importar ${summary.totalNodes} nodos`
                    : "Importar"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
});

ImportTreeDialog.displayName = "ImportTreeDialog";
