import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { ALL_SAMPLE_PROBLEMS } from '../data/sampleProblems';
import { ProblemCategory } from '../types/caed';

interface SampleProblemsViewProps {
  onSelectProblem: (prompt: string) => void;
}

type CategoryFilter = 'all' | ProblemCategory;

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Problems' },
  { id: 'line', label: 'Points & Lines' },
  { id: 'plane', label: 'Planes' },
  { id: 'solid', label: 'Solids' },
  { id: 'isometric', label: 'Isometric' },
];

export function SampleProblemsView({ onSelectProblem }: SampleProblemsViewProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_SAMPLE_PROBLEMS.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.shortTitle.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.keySpecs.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  return (
    <div className="w-full max-w-7xl mx-auto px-6 lg:px-12 py-12 flex flex-col gap-8">
      <div className="flex flex-col gap-2 max-w-2xl">
        <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-primary">
          Engineering Graphics Problem Bank
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface tracking-tight">
          Sample Problems Library
        </h1>
        <p className="text-base text-on-surface-variant leading-relaxed">
          Select any standard curriculum problem to parse its dimensions, generate synced 2D orthographic &amp; 3D models, and inspect step-by-step construction.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-container-lowest border border-outline-variant rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-container-low rounded border border-outline-variant">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === f.id
                  ? 'bg-surface-container-lowest text-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 px-3 py-2 rounded border border-outline-variant bg-surface focus-within:border-primary md:w-72">
          <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search prism, cone, 45°..."
            aria-label="Search sample problems"
            className="w-full bg-transparent text-xs text-on-surface placeholder:text-outline focus:outline-none min-w-0"
          />
        </div>
      </div>

      {/* Problem Grid */}
      {filtered.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-12 text-center flex flex-col items-center gap-3">
          <p className="text-sm text-on-surface-variant">
            No sample problems match "{query}".
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="px-4 py-2 rounded border border-outline-variant text-xs font-medium text-on-surface hover:border-primary cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="relative bg-surface-container-lowest border border-outline-variant p-5 flex flex-col justify-between gap-4 hover:border-primary transition-colors"
            >
              <span className="absolute -top-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -top-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs text-on-surface-variant font-mono-tech">
                  <span className="text-primary font-medium">{item.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.difficulty}</span>
                </div>

                <h2 className="font-display text-lg font-semibold text-on-surface">
                  {item.shortTitle}
                </h2>

                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {item.prompt}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-outline-variant">
                <span className="font-mono-tech text-[11px] text-outline truncate">
                  {item.keySpecs}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectProblem(item.prompt)}
                  className="px-3 py-1.5 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-medium inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <span>Solve</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
