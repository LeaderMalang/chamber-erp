export const addDaysIso = (iso: string, days: number) =>
  new Date(new Date(iso + "T00:00:00Z").getTime() + days * 86400000).toISOString().slice(0, 10);
