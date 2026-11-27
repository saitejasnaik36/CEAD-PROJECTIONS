import { useEffect } from 'react';

export type WorkspaceViewMode = 'split' | '2d' | '3d';

interface GlobalShortcutHandlers {
  onGenerate: () => void;
  onClear: () => void;
  onSwitchWorkspaceView: (mode: WorkspaceViewMode) => void;
  onToggleHelp: () => void;
  onCloseHelp: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function useGlobalShortcuts({
  onGenerate,
  onClear,
  onSwitchWorkspaceView,
  onToggleHelp,
  onCloseHelp,
}: GlobalShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      const mod = e.ctrlKey || e.metaKey;

      // Generate: Ctrl+Enter (or Cmd+Enter)
      if (mod && !e.altKey && e.key === 'Enter') {
        e.preventDefault();
        onGenerate();
        return;
      }

      // Clear: Ctrl+Backspace (or Cmd+Backspace)
      if (mod && !e.altKey && e.key === 'Backspace') {
        e.preventDefault();
        onClear();
        return;
      }

      // Switch Workspace Views: Ctrl+1 / Ctrl+2 / Ctrl+3 (or Cmd+1/2/3)
      if (mod && !e.shiftKey && !e.altKey) {
        if (e.key === '1') {
          e.preventDefault();
          onSwitchWorkspaceView('split');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          onSwitchWorkspaceView('2d');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          onSwitchWorkspaceView('3d');
          return;
        }
        if (e.key === '/') {
          e.preventDefault();
          onToggleHelp();
          return;
        }
      }

      // Unmodified '?' opens shortcut reference when not typing in an input
      if (!mod && !e.altKey && e.key === '?' && !isEditableElement(e.target)) {
        e.preventDefault();
        onToggleHelp();
        return;
      }

      if (e.key === 'Escape') {
        onCloseHelp();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onGenerate, onClear, onSwitchWorkspaceView, onToggleHelp, onCloseHelp]);
}
