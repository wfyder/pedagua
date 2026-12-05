import { useRef, useEffect } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export function Dialog({ title, close, children, className }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} onCancel={close} className={className ? `dialog ${className}` : "dialog"} aria-labelledby="dialog-title">
    <header><h2 id="dialog-title">{title}</h2><button className="icon-button" onClick={close} aria-label="Fechar"><X size={21} /></button></header>
    {children}
  </dialog>
}
