import { Keyboard, X } from 'lucide-react';

export interface ShortcutToastState {
  id: number;
  keys: string;
  label: string;
}

interface ShortcutHUDProps {
  toast: ShortcutToastState | null;
  helpOpen: boolean;
  onCloseHelp: () => void;
}

const SHORTCUT_ITEMS = [
  {
    keys: ['Ctrl', 'Enter'],
    action: 'Generate / Update Figure',
    detail: 'Parses the problem statement and renders it in the Workspace.',
  },
  {
    keys: ['Ctrl', 'Backspace'],
    action: 'Clear Prompt & Reset',
    detail: 'Clears the active problem statement and resets manual parameter sliders.',
  },
  {
    keys: ['Ctrl', '1'],
    action: 'Split 2D + 3D View',
    detail: 'Opens Workspace in synchronized side-by-side 2D & 3D mode.',
  },
  {
    keys: ['Ctrl', '2'],
    action: '2D Orthographic Sheet',
    detail: 'Switches Workspace to full-width 2D drafting sheet view.',
  },
  {
    keys: ['Ctrl', '3'],
    action: '3D Orbital Model View',
    detail: 'Switches Workspace to full-width interactive 3D projection model.',
  },
  {
    keys: ['Ctrl', '/'],
    action: 'Toggle Shortcuts Guide',
    detail: 'Opens or closes this keyboard reference (also works with ?).',
  },
];

export function ShortcutHUD({ toast, helpOpen, onCloseHelp }: ShortcutHUDProps) {
  return (
    <>
      {/* Subtle Live Toast Confirmation */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 pointer-events-none flex items-center gap-2.5 px-3.5 py-2 rounded border border-outline-variant bg-surface-container-lowest/95 backdrop-blur-md shadow-md"
        >
          <kbd className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant font-mono-tech text-[11px] font-medium text-primary">
            {toast.keys}
          </kbd>
          <span className="text-xs font-medium text-on-surface">{toast.label}</span>
        </div>
      )}

      {/* Keyboard Shortcuts Reference Modal */}
      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/35 backdrop-blur-[2px]"
          onClick={onCloseHelp}
        >
          <div
            className="w-full max-w-lg bg-surface-container-lowest border border-outline-variant rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant bg-surface-container-low/60">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-primary" />
                <h2
                  id="shortcuts-modal-title"
                  className="font-display text-base font-semibold text-on-surface"
                >
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseHelp}
                aria-label="Close keyboard shortcuts"
                className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-outline-variant/70 px-5 py-2">
              {SHORTCUT_ITEMS.map((item) => (
                <div
                  key={item.action}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-sm font-medium text-on-surface">
                      {item.action}
                    </span>
                    <span className="text-xs text-on-surface-variant">{item.detail}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k, i) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        {i > 0 && (
                          <span className="text-[10px] text-outline font-mono-tech">+</span>
                        )}
                        <kbd className="px-2 py-1 rounded bg-surface-container-low border border-outline-variant font-mono-tech text-[11px] font-medium text-on-surface">
                          {k}
                        </kbd>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-2.5 border-t border-outline-variant bg-surface-container-low/40 flex items-center justify-between text-[11px] font-mono-tech text-outline">
              <span>macOS: ⌘ Command works in place of Ctrl</span>
              <span>ESC to close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
