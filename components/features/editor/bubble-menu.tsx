import React from 'react';
import { type Editor } from '@tiptap/react';
import { BubbleMenu as TiptapBubbleMenu } from '@tiptap/react/menus';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link as LinkIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface BubbleMenuProps {
  editor: Editor | null;
}

interface BubbleBtnProps {
  onClick: () => void;
  isActive?: boolean;
  children: React.ReactNode;
}

function Btn({ onClick, isActive, children }: BubbleBtnProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "p-1.5 transition-colors",
        isActive
          ? "text-black dark:text-white"
          : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
      )}
    >
      {children}
    </button>
  );
}

export function BubbleMenu({ editor }: BubbleMenuProps) {
  if (!editor) return null;

  const sanitizeUrl = (rawUrl: string): string | null => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (/^(javascript|vbscript|data):/i.test(trimmed)) {
      return null;
    }
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
      return trimmed;
    }
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return `https://${trimmed}`;
    }
    if (/^(https?|mailto|tel):/i.test(trimmed)) {
      return trimmed;
    }
    return null;
  };

  const setLink = () => {
    const previousUrl = editor.getAttributes('link').href;
    const url = window.prompt('URL del enlace:', previousUrl);
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    const safe = sanitizeUrl(url);
    if (!safe) {
      toast.error('URL no permitida o insegura');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
  };

  return (
    <TiptapBubbleMenu
      editor={editor}
      className="flex items-center gap-0.5 p-1 glass-panel rounded-lg shadow-xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90"
      shouldShow={({ editor, view, state, from, to }) => {
        // Only show when the editor is editable and has focus
        if (!editor.isEditable) return false;
        if (!view.hasFocus()) return false;

        const { selection, doc } = state;

        // Only show when content is actively selected/highlighted (no on simple cursor click)
        if (selection.empty || from === to) return false;
        if (!doc.textBetween(from, to).length) return false;

        const { $from, $to } = selection;
        
        // Check if selection is within a video node
        let inVideo = false;
        state.doc.nodesBetween($from.pos, $to.pos, (node) => {
          if (node.type.name === 'video') {
            inVideo = true;
            return false; // Stop traversal
          }
        });
        
        // Don't show bubble menu if inside a video node
        if (inVideo) return false;
        
        return true;
      }}
    >
      <Btn onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive('bold')}>
        <Bold className="w-4 h-4" />
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive('italic')}>
        <Italic className="w-4 h-4" />
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive('strike')}>
        <Strikethrough className="w-4 h-4" />
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleCode().run()} isActive={editor.isActive('code')}>
        <Code className="w-4 h-4" />
      </Btn>
      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800 mx-1" />
      <Btn onClick={setLink} isActive={editor.isActive('link')}>
        <LinkIcon className="w-4 h-4" />
      </Btn>
    </TiptapBubbleMenu>
  );
}
