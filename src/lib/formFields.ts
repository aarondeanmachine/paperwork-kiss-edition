export function isSignedDateLabel(label: string): boolean {
  return /\bdate\s+signed\b|\bsigned\s+date\b/i.test(label)
}

export function todayLocalDate(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
