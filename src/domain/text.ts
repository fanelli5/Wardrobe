export function plural(name: string): string {
  if (/s$/i.test(name)) return name;
  if (/(ch|sh|x)$/i.test(name)) return name + 'es';
  return name + 's';
}

export function wornLabel(n: number): string {
  if (n === 0) return 'Never worn';
  if (n === 1) return 'Worn once';
  return `Worn ${n} times`;
}

/** "Add a watch", "Add sunglasses", "Add pants" */
export function addLabel(slotName: string): string {
  const n = slotName.toLowerCase();
  return /s$/.test(n) ? `Add ${n}` : `Add ${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
}

export function itemLabel(item: { name?: string } | undefined, slotName: string): string {
  return item?.name?.trim() || slotName;
}
