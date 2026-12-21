type UnitDraft = { name: string; departments: { name: string }[] };

const nameKey = (name: string): string => name.trim().toLocaleLowerCase();

function firstRepeat(names: string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    if (!name.trim()) continue;
    if (seen.has(nameKey(name))) return name.trim();
    seen.add(nameKey(name));
  }
  return null;
}

export function duplicateUnitName(sites: UnitDraft[]): string | null {
  const site = firstRepeat(sites.map((s) => s.name));
  if (site) return site;
  for (const s of sites) {
    const department = firstRepeat(s.departments.map((d) => d.name));
    if (department) return department;
  }
  return null;
}
