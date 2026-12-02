import PageHeader from '../../components/layout/PageHeader';
import { lensTypeLabel } from '../../db/db';
import { useActiveSession, useLensSets, usePrescriptions, useStock, useSupplies } from '../../hooks/useLensData';
import { useNow } from '../../hooks/useNow';
import LensSwitcher from '../lenses/LensSwitcher';
import LensDetailsCard from './LensDetailsCard';
import PrescriptionCard from './PrescriptionCard';
import StockSection from './StockSection';
import SupplyCard from './SupplyCard';

export default function SuppliesPage() {
  const now = useNow(60000);
  const sets = useLensSets();
  const lens = sets?.current;
  const stock = useStock(lens?.id);
  const supplies = useSupplies();
  const prescriptions = usePrescriptions(lens?.id);
  const active = useActiveSession();
  const cosmetic = !!lens?.cosmetic;

  const header = (
    <PageHeader
      title="Supplies"
      subtitle={cosmetic ? 'Lenses, case, solution and lens details' : 'Lenses, case, solution and prescription'}
    />
  );
  if ([sets, stock, supplies, prescriptions, active].some((v) => v === undefined) || !lens) return header;

  const lensLabel = lensTypeLabel(lens);

  return (
    <>
      {header}
      <div className="flex flex-col gap-5">
        <LensSwitcher lenses={sets.lenses} current={lens} wornLensId={active?.lensId} />

        <StockSection
          stock={stock}
          lensId={lens.id}
          prescriptions={cosmetic ? {} : prescriptions}
          replacementDays={lens.replacementDays}
        />

        <section aria-labelledby="care-h" className="flex flex-col gap-2">
          <h2 id="care-h" className="m-0 text-[13px] font-semibold tracking-wide text-muted uppercase">
            Case and solution
          </h2>
          <div className="overflow-hidden rounded-[20px] border border-line bg-surface">
            <SupplyCard id="case" supply={supplies.case} now={now} />
            <SupplyCard id="solution" supply={supplies.solution} now={now} last />
          </div>
        </section>

        {cosmetic ? (
          <LensDetailsCard
            key={lens.id}
            lensId={lens.id}
            details={prescriptions.left}
            brand={lens.brand}
            lensLabel={lensLabel}
          />
        ) : (
          <PrescriptionCard
            key={lens.id}
            lensId={lens.id}
            prescriptions={prescriptions}
            brand={lens.brand}
            lensLabel={lensLabel}
          />
        )}
      </div>
    </>
  );
}
