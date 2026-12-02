import { useState } from 'react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { savePrescriptions } from '../../db/actions';
import { formatNumber } from '../../domain/supplies';

// Lens details for colour / cosmetic lenses: no power, one set of values for
// both eyes (stored on both prescription rows so switching modes keeps them).

const DECIMAL = '[0-9]{1,2}([.,][0-9]{1,2})?';
const INPUT =
  'min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-base font-normal text-fg invalid:border-danger';
const LABEL = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-fg-soft';

const num = (v) => {
  const t = String(v ?? '').replace(',', '.');
  return t === '' ? null : Number(t);
};

export default function LensDetailsCard({ lensId, details, brand, lensLabel }) {
  const [form, setForm] = useState(null);
  const has = !!(details && (details.color || details.baseCurve != null || details.diameter != null || brand));

  function startEdit() {
    setForm({
      brand: brand ?? '',
      color: details?.color ?? '',
      baseCurve: details?.baseCurve ?? '',
      diameter: details?.diameter ?? '',
    });
  }

  async function save(e) {
    e.preventDefault();
    const row = {
      power: 0, // plano: no vision correction
      cylinder: null,
      axis: null,
      color: form.color.trim(),
      baseCurve: num(form.baseCurve),
      diameter: num(form.diameter),
    };
    await savePrescriptions({ lensId, left: row, right: row, brand: form.brand });
    setForm(null);
  }

  const header = (
    <div className="flex items-center justify-between">
      <h2 id="rx-h" className="m-0 text-[13px] font-semibold tracking-wide text-muted uppercase">
        Lens details
      </h2>
      {has && !form && (
        <button
          type="button"
          onClick={startEdit}
          className="min-h-11 cursor-pointer border-0 bg-transparent px-1 text-sm font-semibold text-accent"
        >
          Edit
        </button>
      )}
    </div>
  );

  if (form) {
    const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
    const setNum = (k) => (e) => setForm({ ...form, [k]: e.target.value.replace(/[^0-9.,]/g, '') });
    return (
      <section aria-labelledby="rx-h" className="flex flex-col gap-2">
        {header}
        <Card as="form" onSubmit={save} className="flex flex-col gap-4 p-4">
          <label className={LABEL}>
            Brand
            <input type="text" value={form.brand} onChange={set('brand')} className={INPUT} />
          </label>
          <label className={LABEL}>
            Colour
            <input type="text" placeholder="Hazel" value={form.color} onChange={set('color')} className={INPUT} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>
              Base curve (BC)
              <input
                type="text"
                inputMode="decimal"
                pattern={DECIMAL}
                placeholder="8.6"
                value={form.baseCurve}
                onChange={setNum('baseCurve')}
                className={INPUT}
              />
            </label>
            <label className={LABEL}>
              Diameter (DIA)
              <input
                type="text"
                inputMode="decimal"
                pattern={DECIMAL}
                placeholder="14.2"
                value={form.diameter}
                onChange={setNum('diameter')}
                className={INPUT}
              />
            </label>
          </div>
          <p className="m-0 text-xs leading-relaxed text-muted">
            From the box or your fitting. Even without correction, lenses need to fit your eye.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" className="text-fg" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </div>
        </Card>
      </section>
    );
  }

  if (!has) {
    return (
      <section aria-labelledby="rx-h" className="flex flex-col gap-2">
        {header}
        <Card className="flex flex-col gap-3 p-4">
          <p className="m-0 text-sm leading-relaxed text-muted">Save the brand, colour and size so reordering is easy.</p>
          <Button variant="secondary" onClick={startEdit}>
            Add lens details
          </Button>
        </Card>
      </section>
    );
  }

  return (
    <section aria-labelledby="rx-h" className="flex flex-col gap-2">
      {header}
      <Card className="flex flex-col gap-3 p-4">
        <span className="text-[15px] font-semibold">
          {brand || 'Brand not set'} · {lensLabel} · no correction
        </span>
        <dl className="m-0 grid grid-cols-3 gap-2 text-sm">
          {[
            ['Colour', details?.color || '—'],
            ['BC', formatNumber(details?.baseCurve)],
            ['DIA', formatNumber(details?.diameter)],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="text-xs font-semibold text-muted">{k}</dt>
              <dd className="m-0 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  );
}
