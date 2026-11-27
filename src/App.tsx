import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivePage, Header } from './components/Header';
import { Footer } from './components/Footer';
import { EntryOverviewView } from './components/EntryOverviewView';
import { LandingView } from './components/LandingView';
import { WorkspaceView } from './components/WorkspaceView';
import { ProjectionTypesView } from './components/ProjectionTypesView';
import { SampleProblemsView } from './components/SampleProblemsView';
import { ShortcutHUD, ShortcutToastState } from './components/ShortcutHUD';
import { updatePromptTextForSides } from './engine/parser';
import { useGlobalShortcuts, WorkspaceViewMode } from './hooks/useGlobalShortcuts';

const DEFAULT_PROMPT =
  'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP.';

const PAGE_TO_HASH: Record<ActivePage, string> = {
  entry: '#/',
  home: '#/dashboard',
  workspace: '#/workspace',
  'projection-types': '#/projection-types',
  'sample-problems': '#/sample-problems',
};

const VIEW_MODE_LABELS: Record<WorkspaceViewMode, { keys: string; label: string }> = {
  split: { keys: 'Ctrl + 1', label: 'Split 2D + 3D View' },
  '2d': { keys: 'Ctrl + 2', label: '2D Orthographic Sheet' },
  '3d': { keys: 'Ctrl + 3', label: '3D Model View' },
};

function getPageFromHash(): ActivePage {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  if (hash === 'dashboard') return 'home';
  if (hash === 'workspace') return 'workspace';
  if (hash === 'projection-types') return 'projection-types';
  if (hash === 'sample-problems') return 'sample-problems';
  return 'entry';
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>(() => getPageFromHash());
  const [prompt, setPrompt] = useState<string>(DEFAULT_PROMPT);
  const [workspaceViewMode, setWorkspaceViewMode] = useState<WorkspaceViewMode>('split');
  const [workspaceResetSignal, setWorkspaceResetSignal] = useState<number>(0);
  const [workspaceInitialSides, setWorkspaceInitialSides] = useState<number | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [shortcutToast, setShortcutToast] = useState<ShortcutToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const triggerToast = useCallback((keys: string, label: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setShortcutToast({ id: Date.now(), keys, label });
    toastTimerRef.current = window.setTimeout(() => {
      setShortcutToast(null);
      toastTimerRef.current = null;
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActivePage(getPageFromHash());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback((page: ActivePage, sectionId?: string) => {
    const nextHash = PAGE_TO_HASH[page];
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setActivePage(page);
    if (sectionId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleLaunchWorkspace = useCallback(
    (nextPrompt: string, mode: WorkspaceViewMode = 'split', customSides: number | null = null) => {
      const syncedPrompt =
        customSides !== null && customSides >= 3 && customSides <= 12
          ? updatePromptTextForSides(nextPrompt, customSides)
          : nextPrompt;
      setPrompt(syncedPrompt);
      setWorkspaceViewMode(mode);
      setWorkspaceInitialSides(customSides);
      setWorkspaceResetSignal((n) => n + 1);
      const nextHash = PAGE_TO_HASH.workspace;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setActivePage('workspace');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  // Global shortcut: Ctrl+Enter -> Generate / Update Figure
  const handleGlobalGenerate = useCallback(() => {
    const effectivePrompt = prompt.trim() || DEFAULT_PROMPT;
    setPrompt(effectivePrompt);
    setWorkspaceResetSignal((n) => n + 1);
    if (activePage !== 'workspace') {
      const nextHash = PAGE_TO_HASH.workspace;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setActivePage('workspace');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      triggerToast('Ctrl + Enter', 'Generated Figure in Workspace');
    } else {
      triggerToast('Ctrl + Enter', 'Updated Projection Drawing');
    }
  }, [activePage, prompt, triggerToast]);

  // Global shortcut: Ctrl+Backspace -> Clear Prompt & Reset Overrides
  const handleGlobalClear = useCallback(() => {
    setPrompt('');
    setWorkspaceInitialSides(null);
    setWorkspaceResetSignal((n) => n + 1);
    triggerToast('Ctrl + Backspace', 'Prompt Cleared');
    window.requestAnimationFrame(() => {
      const inputEl = document.querySelector<HTMLInputElement>(
        'input[data-caed-prompt-input="true"]'
      );
      if (inputEl) {
        inputEl.focus();
      }
    });
  }, [triggerToast]);

  // Global shortcuts: Ctrl+1 / Ctrl+2 / Ctrl+3 -> Switch Workspace Views
  const handleSwitchWorkspaceView = useCallback(
    (mode: WorkspaceViewMode) => {
      setWorkspaceViewMode(mode);
      if (activePage !== 'workspace') {
        const nextHash = PAGE_TO_HASH.workspace;
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
        setActivePage('workspace');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const meta = VIEW_MODE_LABELS[mode];
      triggerToast(meta.keys, meta.label);
    },
    [activePage, triggerToast]
  );

  useGlobalShortcuts({
    onGenerate: handleGlobalGenerate,
    onClear: handleGlobalClear,
    onSwitchWorkspaceView: handleSwitchWorkspaceView,
    onToggleHelp: useCallback(() => setShortcutsOpen((prev) => !prev), []),
    onCloseHelp: useCallback(() => setShortcutsOpen(false), []),
  });

  const showHeader = activePage !== 'entry';

  return (
    <div className="min-h-screen flex flex-col bg-surface bg-drafting-grid text-on-surface">
      {showHeader && <Header activePage={activePage} onNavigate={handleNavigate} />}

      <main className={`w-full flex-1 ${showHeader ? 'pt-16' : 'pt-0'}`}>
        {activePage === 'entry' && (
          <EntryOverviewView onEnterDashboard={() => handleNavigate('home')} />
        )}

        {activePage === 'home' && (
          <LandingView
            prompt={prompt}
            onPromptChange={setPrompt}
            onGenerateInWorkspace={handleLaunchWorkspace}
            onOpenWorkspace={() => handleNavigate('workspace')}
          />
        )}

        {activePage === 'workspace' && (
          <WorkspaceView
            prompt={prompt}
            onPromptChange={setPrompt}
            viewMode={workspaceViewMode}
            onViewModeChange={setWorkspaceViewMode}
            resetSignal={workspaceResetSignal}
            initialSides={workspaceInitialSides}
            onClearPrompt={handleGlobalClear}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
        )}

        {activePage === 'projection-types' && (
          <ProjectionTypesView
            onLoadExample={(exPrompt) => handleLaunchWorkspace(exPrompt, 'split')}
          />
        )}

        {activePage === 'sample-problems' && (
          <SampleProblemsView
            onSelectProblem={(probPrompt) => handleLaunchWorkspace(probPrompt, 'split')}
          />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />

      <ShortcutHUD
        toast={shortcutToast}
        helpOpen={shortcutsOpen}
        onCloseHelp={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
