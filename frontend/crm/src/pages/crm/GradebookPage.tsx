import { JournalGradingTable } from "@lang-school/shared";

export function GradebookPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Электронный журнал</h2>
      <p className="text-sm text-slate-600">
        Выставление оценок и отметка посещаемости по урокам.
      </p>
      <JournalGradingTable entries={[]} />
    </section>
  );
}
