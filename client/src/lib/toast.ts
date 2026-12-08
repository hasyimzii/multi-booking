import { toast } from "sonner";

export { toast };
/** Use as a mutation `onError` handler. */
export const toastError = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
