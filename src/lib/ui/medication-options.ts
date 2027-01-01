export const MEDICATION_OPTIONS = ["Madopar", "Pramipex"] as const;
export const DOSAGE_OPTIONS = ["100 mg", "200 mg", "0.25 mg"] as const;

export type MedicationOption = (typeof MEDICATION_OPTIONS)[number];
export type DosageOption = (typeof DOSAGE_OPTIONS)[number];
