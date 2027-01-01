const UAE_RESTRICTED_SUBSTANCES = [
  'furaltadone',
  'furazolidone',
  'nitrofurazone',
  'nitrofurantoin',
  'chloramphenicol',
  'gentian violet',
  'crystal violet',
  'methyl violet',
];

export function isRestrictedUAE(genericName: string | null | undefined): boolean {
  if (!genericName) return false;
  const lower = genericName.toLowerCase();
  return UAE_RESTRICTED_SUBSTANCES.some((s) => lower.includes(s));
}
