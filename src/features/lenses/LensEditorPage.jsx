import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { addLens, deleteLens, updateLens } from '../../db/actions';
import { DEFAULT_SETTINGS } from '../../db/db';
import { useLensSets } from '../../hooks/useLensData';
import { CosmeticField, EyesLinkedField, LensTypeField } from '../settings/fields';
import LensNameField from './LensNameField';

/** Add a lens set (/settings/lens/new) or edit one (/settings/lens/:id). */
export default function LensEditorPage() {
  const { lensId } = useParams();
  const sets = useLensSets();
  if (!sets) return null;
  const isNew = lensId === 'new';
  const lens = isNew ? null : sets.lenses.find((l) => String(l.id) === lensId);
  if (!isNew && !lens) return <Navigate to="/settings" replace />;
  return <Editor key={lensId} lens={lens} lenses={sets.lenses} />;
}

function Editor({ lens, lenses }) {
  const navigate = useNavigate();
  const isNew = !lens;
  const [form, setForm] = useState(() =>
    lens
      ? {
          name: lens.name,
          cosmetic: !!lens.cosmetic,
          lensType: lens.lensType,
          replacementDays: lens.replacementDays,
          eyesLinked: lens.eyesLinked ?? true,
        }
      : {
          name: '',
          cosmetic: false,
          lensType: DEFAULT_SETTINGS.lensType,
          replacementDays: DEFAULT_SETTINGS.replacementDays,
          eyesLinked: true,
        },
  );
  const [error, setError] = useState('');
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const taken = lenses.filter((l) => l.id !== lens?.id).map((l) => l.name);

  useEffect(() => setError(''), [form.name]);

  async function save(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setError('Give this lens a nickname.');
    if (taken.some((t) => t.toLowerCase() === name.toLowerCase())) return setError('You already have a lens with that name.');
    if (isNew) await addLens({ ...form, name });
    else await updateLens(lens.id, { ...form, name });
    navigate(isNew ? '/' : '/settings', { replace: true });
  }

  async function remove() {
    if (!confirm(`Remove ${lens.name}? Its countdown, spares and details are deleted. Past lenses stay in History.`)) return;
    await deleteLens(lens.id);
    navigate('/settings', { replace: true });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <header className="-ml-3 flex items-center gap-2">
        <Link to="/settings" aria-label="Back to Settings" className="flex size-11 items-center justify-center rounded-xl text-fg">
          <ChevronLeft aria-hidden="true" size={22} />
        </Link>
        <h1 className="m-0 text-lg font-bold">{isNew ? 'Add a lens' : `Edit ${lens.name}`}</h1>
      </header>

      <Card className="flex flex-col gap-5">
        <LensNameField value={form.name} onChange={(name) => set({ name })} taken={taken} />
        {error && (
          <p role="alert" className="-mt-3 m-0 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <CosmeticField value={form.cosmetic} onChange={(cosmetic) => set({ cosmetic })} />
        <LensTypeField
          lensType={form.lensType}
          replacementDays={form.replacementDays}
          onChange={({ lensType, replacementDays }) => set({ lensType, replacementDays })}
        />
        {form.lensType !== 'daily' && (
          <EyesLinkedField value={form.eyesLinked} onChange={(eyesLinked) => set({ eyesLinked })} />
        )}
      </Card>

      {isNew && (
        <p className="m-0 text-sm leading-relaxed text-muted">
          After saving, tap “I opened a new pack” on Home to start its countdown, and add spares under Supplies.
        </p>
      )}

      <Button type="submit">{isNew ? 'Add lens' : 'Save'}</Button>
      {!isNew && lenses.length > 1 && (
        <button
          type="button"
          onClick={remove}
          className="min-h-12 cursor-pointer rounded-[14px] border border-danger/40 bg-danger-soft text-base font-semibold text-danger"
        >
          Remove this lens
        </button>
      )}
    </form>
  );
}
