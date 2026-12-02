import { ChevronRight } from 'lucide-react';
import { lensTypeLabel } from '../../db/db';
import { selectLens } from '../../db/actions';
import { cycleStatus } from '../../domain/cycles';

const TONE = { ok: 'text-muted', soon: 'text-warn', due: 'text-danger', overdue: 'text-danger' };

function summary(lens, cycles, now) {
  if (lens.lensType === 'daily') return { text: 'Daily lenses', tone: 'text-muted' };
  const open = [cycles?.left, cycles?.right].filter(Boolean);
  if (!open.length) return { text: 'Not started', tone: 'text-muted' };
  const s = open.map((c) => cycleStatus(c, now)).sort((a, b) => a.daysLeft - b.daysLeft)[0];
  let text;
  if (s.daysLeft > 1) text = `${s.daysLeft} days left`;
  else if (s.daysLeft === 1) text = '1 day left';
  else if (s.daysLeft === 0) text = 'Replace today';
  else text = `${-s.daysLeft} ${s.daysLeft === -1 ? 'day' : 'days'} overdue`;
  return { text, tone: TONE[s.state] };
}

/** Countdowns of the lens sets that aren't selected. Tapping one selects it. */
export default function OtherLenses({ lenses, current, allCycles, now }) {
  const others = lenses.filter((l) => l.id !== current.id);
  if (!others.length) return null;
  return (
    <section aria-labelledby="other-lenses-h" className="flex flex-col gap-2">
      <h2 id="other-lenses-h" className="m-0 text-[13px] font-semibold tracking-wide text-muted uppercase">
        Other lenses
      </h2>
      <ul className="m-0 list-none overflow-hidden rounded-[20px] border border-line bg-surface p-0">
        {others.map((l) => {
          const s = summary(l, allCycles[l.id], now);
          return (
            <li key={l.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => selectLens(l.id)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3 text-left text-fg"
              >
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-semibold">{l.name}</span>
                  <span className="text-[13px] text-muted">
                    {lensTypeLabel(l)}
                    {l.cosmetic ? ' · colour only' : ''}
                  </span>
                </span>
                <span className={`text-sm font-semibold ${s.tone}`}>{s.text}</span>
                <ChevronRight aria-hidden="true" size={18} className="text-muted" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
