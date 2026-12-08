import { BOOKING_STATUS_LABELS, type BookingStatus } from "@mb/shared";
import { Badge } from "./ui/badge";

const variant = { pending: "warning", confirmed: "default", completed: "success", cancelled: "destructive", no_show: "secondary" } as const;
export const StatusBadge = ({ status }: { status: BookingStatus }) => <Badge variant={variant[status]}>{BOOKING_STATUS_LABELS[status]}</Badge>;
