import { selectLens } from '../../db/actions';

/**
 * Chips for choosing which lens set Home / Supplies show. Hidden with only one
 * lens. A green dot marks the lens currently being worn.
 */
export default function LensSwitcher({ lenses, current, wornLensId }) {
  if (!lenses || lenses.length < 2) return null;
  return (
    <div role="group" aria-label="Lens" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
      {lenses.map((l) => {
        const selected = l.id === current?.id;
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={selected}
            onClick={() => selectLens(l.id)}
            className={`flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
              selected ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-fg-soft'
            }`}
          >
            {l.id === wornLensId && (
              <span
                aria-label="being worn"
                className={`size-2 rounded-full ${selected ? 'bg-on-accent' : 'bg-ok'}`}
              />
            )}
            {l.name}
          </button>
        );
      })}
    </div>
  );
}
