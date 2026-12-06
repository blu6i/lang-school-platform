import { JournalGradingTable } from "@lang-school/shared";

/** Страница электронного журнала успеваемости и посещаемости. */
export function GradebookPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Электронный журнал</h2>
      <JournalGradingTable entries={[]} />
    </section>
  );
}
