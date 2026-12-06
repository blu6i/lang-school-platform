import type { GradebookEntry } from "../../entities/lesson/types";
import { Input } from "../../shared/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../shared/ui/table";

export interface JournalGradingTableProps {
  entries: GradebookEntry[];
  onChangeEntry?: (entry: GradebookEntry) => void;
}

/** Таблица журнала успеваемости для отметки посещаемости, оценок и комментариев учеников. */
export function JournalGradingTable({ entries, onChangeEntry }: JournalGradingTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>ID ученика</TableHead>
          <TableHead>Присутствие</TableHead>
          <TableHead>Оценка</TableHead>
          <TableHead>Комментарий</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => (
          <TableRow key={entry.id}>
            <TableCell>#{entry.student_id}</TableCell>
            <TableCell>
              <input
                type="checkbox"
                checked={entry.is_present}
                onChange={(e) =>
                  onChangeEntry?.({ ...entry, is_present: e.target.checked })
                }
              />
            </TableCell>
            <TableCell className="w-28">
              <Input
                type="number"
                value={entry.score ?? ""}
                onChange={(e) =>
                  onChangeEntry?.({
                    ...entry,
                    score: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </TableCell>
            <TableCell>
              <Input
                value={entry.comment}
                onChange={(e) =>
                  onChangeEntry?.({ ...entry, comment: e.target.value })
                }
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
