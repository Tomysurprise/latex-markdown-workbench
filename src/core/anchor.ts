export function anchor(label: string): string {
  return 'lm-eq-' + Array.from(new TextEncoder().encode(label), byte => byte.toString(16).padStart(2, '0')).join('')
}
