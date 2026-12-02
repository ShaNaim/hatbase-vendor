import { notFound } from 'next/navigation'

// Unknown /admin/... paths render admin/not-found.tsx inside the admin shell.
export default function AdminCatchAll() {
  notFound()
}
