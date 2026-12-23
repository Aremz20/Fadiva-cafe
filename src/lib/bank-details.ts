interface BankSettings {
  manualPaymentsEnabled: boolean;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
}

/** The account customers may transfer to, or null unless transfers are on and every detail is filled in. */
export function bankDetails(s: BankSettings) {
  if (!s.manualPaymentsEnabled || !s.bankName || !s.bankAccountName || !s.bankAccountNumber) return null;
  return { bank: s.bankName, name: s.bankAccountName, number: s.bankAccountNumber };
}
