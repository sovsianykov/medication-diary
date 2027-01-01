import type { StatisticsRange } from "../domain/statistics";
import type { LocalMedicationRepository } from "./repository";

export function loadStatistics(
  repository: Pick<LocalMedicationRepository, "listReportData">,
  { start, end, timeZone }: StatisticsRange,
): ReturnType<LocalMedicationRepository["listReportData"]> {
  return repository.listReportData(start, end, timeZone);
}

/** Include legacy names even if they have no doses in the current range. */
export async function listMedicationNames(
  repository: Pick<LocalMedicationRepository, "list">,
): Promise<string[]> {
  const records = await repository.list();
  return [...new Set(records.map((record) => record.medicationName))];
}
