import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

export interface ConfirmOptions { title: string; description?: string; confirmText?: string; destructive?: boolean }
type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<ConfirmFn>(() => Promise.resolve(false));
/** Promise-based replacement for window.confirm(): `if (await confirm({ title: "Delete?" })) ...` */
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState<ConfirmOptions>({ title: "" }); // kept after close so the text doesn't vanish mid-animation
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((o) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setOpts(o); setOpen(true);
  }), []);
  const close = (v: boolean) => { resolver.current?.(v); resolver.current = null; setOpen(false); };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={open} onOpenChange={(o) => !o && close(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>{opts.title}</DialogTitle>
          {opts.description && <DialogDescription className="text-sm text-muted-foreground">{opts.description}</DialogDescription>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button variant={opts.destructive ? "destructive" : "default"} onClick={() => close(true)} autoFocus>{opts.confirmText ?? "Confirm"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
