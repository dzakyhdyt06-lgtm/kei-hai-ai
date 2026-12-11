"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Delete, Loader2 } from "lucide-react";
import { forgotPinAction, verifyPinAction } from "@/app/unlock/actions";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinPad({ length, next }: { length: number; next: string }) {
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [pending, start] = useTransition();

  const submit = useCallback((value: string) => {
    start(async () => {
      const res = await verifyPinAction(value, next);
      if (res.ok) { window.location.replace(res.next); return; }
      setMessage(res.message);
      setShake(true);
      setTimeout(() => setShake(false), 450);
      setPin("");
      if (res.locked) setTimeout(() => window.location.replace("/login"), 1800);
    });
  }, [next]);

  const press = useCallback((k: string) => {
    if (pending) return;
    if (k === "del") { setPin(p => p.slice(0, -1)); return; }
    if (!/^[0-9]$/.test(k)) return;
    setMessage(null);
    setPin(p => (p.length >= length ? p : p + k));
  }, [length, pending]);

  // PIN lengkap -> langsung diperiksa (efek samping di luar updater state).
  useEffect(() => {
    if (pin.length === length && !pending) submit(pin);
  }, [pin, length, pending, submit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <div className="pin">
      <div className={`pin-dots${shake ? " shake" : ""}`} aria-label={`PIN, ${pin.length} dari ${length} angka`}>
        {Array.from({ length }, (_, i) => <span key={i} className={i < pin.length ? "on" : ""} />)}
      </div>
      <div className="pin-msg" role="status">{pending ? <Loader2 size={14} className="spin" /> : message ?? "Masukkan PIN"}</div>
      <div className="pin-keys">
        {KEYS.map((k, i) => k === "" ? <span key={i} /> :
          <button key={i} type="button" className={`pin-key${k === "del" ? " pin-del" : ""}`} onClick={() => press(k)} disabled={pending}
            aria-label={k === "del" ? "Hapus" : k}>
            {k === "del" ? <Delete size={20} /> : k}
          </button>)}
      </div>
      <form action={forgotPinAction}>
        <button type="submit" className="pin-forgot">Lupa PIN? Masuk pakai password</button>
      </form>
    </div>
  );
}
