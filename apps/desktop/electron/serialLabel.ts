export interface PortNames { portName: string; displayName?: string; vendorId?: string; productId?: string }

/** A name a person can recognise: the product first, then where it is plugged in. */
export function portLabel({ portName, displayName, vendorId, productId }: PortNames): string {
  const usb = vendorId && productId ? [vendorId, productId].map((n) => Number(n).toString(16).padStart(4, "0")).join(":") : "";
  return [displayName, portName, usb && `USB ${usb}`].filter(Boolean).join(" · ");
}
