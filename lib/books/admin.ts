export async function listManagedBooks() {
  const response = await fetch('/api/admin/books', { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Unable to load admin books.')
  return result.books ?? []
}

export async function updateBookVisibility(id: string, isPublic: boolean) {
  const response = await fetch('/api/admin/books', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, isPublic }) })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? 'Unable to update book.')
}
