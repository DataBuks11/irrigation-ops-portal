import * as XLSX from "xlsx";
import type { AuditTrailEntry, IrrigationLog } from "@/types/irrigation";
import { getTodayDateIST } from "@/lib/formatters";

export function exportIrrigationWorkbook(
  logs: IrrigationLog[],
  auditTrail: AuditTrailEntry[]
): void {
  const dailyRows = logs.map((row) => ({
    "Log ID": row.id,
    Date: row.log_date,
    Sector: row.sector,
    "Valve ID": row.valve_id,
    "Duration (mins)": Number(row.duration_mins),
    "Pressure (bar)": Number(row.pressure_bar),
    Operator: row.operator_name,
    Status: row.status,
    Revision: `v${row.revision ?? 1}`,
    Notes: row.notes ?? "",
    "Created At": row.created_at,
    "Updated At": row.updated_at,
  }));

  const historyRows = auditTrail.map((entry) => ({
    "Event ID": entry.id,
    Timestamp: entry.created_at,
    Action: entry.action_type,
    Actor: entry.actor_name,
    Summary: entry.summary,
    "Target Log ID": entry.log_id ?? "",
    "Before Values": entry.before_data ? JSON.stringify(entry.before_data) : "",
    "After Values": entry.after_data ? JSON.stringify(entry.after_data) : "",
  }));

  const dailySheet =
    dailyRows.length > 0
      ? XLSX.utils.json_to_sheet(dailyRows)
      : XLSX.utils.aoa_to_sheet([
          [
            "Log ID",
            "Date",
            "Sector",
            "Valve ID",
            "Duration (mins)",
            "Pressure (bar)",
            "Operator",
            "Status",
            "Revision",
            "Notes",
            "Created At",
            "Updated At",
          ],
        ]);

  dailySheet["!cols"] = [
    { wch: 36 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 18 },
    { wch: 12 },
    { wch: 10 },
    { wch: 30 },
    { wch: 24 },
    { wch: 24 },
  ];

  const historySheet =
    historyRows.length > 0
      ? XLSX.utils.json_to_sheet(historyRows)
      : XLSX.utils.aoa_to_sheet([
          [
            "Event ID",
            "Timestamp",
            "Action",
            "Actor",
            "Summary",
            "Target Log ID",
            "Before Values",
            "After Values",
          ],
        ]);

  historySheet["!cols"] = [
    { wch: 36 },
    { wch: 24 },
    { wch: 12 },
    { wch: 18 },
    { wch: 46 },
    { wch: 36 },
    { wch: 40 },
    { wch: 40 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, dailySheet, "Daily_Irrigation_Log");
  XLSX.utils.book_append_sheet(workbook, historySheet, "Change_History");

  const today = getTodayDateIST();
  XLSX.writeFile(workbook, `Irrigation_Ops_Log_${today}.xlsx`);
}
