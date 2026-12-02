import { LENS_NAME_SUGGESTIONS } from '../../db/db';

/** Nickname input with one-tap suggestions. */
export default function LensNameField({ value, onChange, taken = [] }) {
  const suggestions = LENS_NAME_SUGGESTIONS.filter((n) => n !== value && !taken.includes(n));
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-sm font-semibold">
        Nickname
        <input
          type="text"
          required
          maxLength={24}
          value={value}
          placeholder="Regular"
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 rounded-xl border border-line bg-surface px-3 text-base font-normal text-fg"
        />
      </label>
      <div role="group" aria-label="Name suggestions" className="flex flex-wrap gap-2">
        {suggestions.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className="min-h-9 cursor-pointer rounded-full border border-line bg-bg px-3 text-sm font-medium text-fg-soft hover:text-fg"
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
