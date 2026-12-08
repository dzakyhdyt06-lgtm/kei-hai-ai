'use client';

import { useFormStatus } from "react-dom";

// Tombol submit yang minta konfirmasi dulu (untuk aksi hapus).
export function ConfirmButton({ message, children, className, title }: { message: string; children: React.ReactNode; className?: string; title?: string }) {
  const { pending } = useFormStatus();
  return <button
    type="submit"
    className={className}
    title={title}
    aria-label={title}
    disabled={pending}
    onClick={e => { if (!window.confirm(message)) e.preventDefault(); }}
  >{pending ? "…" : children}</button>;
}

// Tombol submit biasa yang menampilkan status "menyimpan".
export function SubmitButton({ children, pendingText = "Menyimpan…", className = "btn" }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending}>{pending ? pendingText : children}</button>;
}
