import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Phones (< md) only — put on a container (a dialog, a profile's content
 * column) so every form inside it is one column: multi-column field grids
 * stack, spanning cells go full width, and Input / Select / Textarea fill
 * the row. Week grids (grid-cols-7) and label/value templates
 * (grid-cols-[…]) keep their columns. No effect at md and up.
 */
export const PHONE_ONE_COLUMN =
  "max-md:[&_.grid-cols-2]:grid-cols-1 max-md:[&_.grid-cols-3]:grid-cols-1 max-md:[&_.grid-cols-4]:grid-cols-1 max-md:[&_.grid-cols-5]:grid-cols-1 max-md:[&_.grid-cols-6]:grid-cols-1 max-md:[&_.grid-cols-12]:grid-cols-1 max-md:[&_.col-span-2]:col-span-full max-md:[&_.col-span-3]:col-span-full max-md:[&_.col-span-4]:col-span-full max-md:[&_.col-span-6]:col-span-full max-md:[&_.col-span-8]:col-span-full max-md:[&_[data-slot=input]]:w-full max-md:[&_[data-slot=select-trigger]]:w-full max-md:[&_[data-slot=textarea]]:w-full";

/**
 * Phones (< md) only — put on a container (a dialog, a profile page) so every
 * button inside it is at least 44 x 44px to tap, including the hand-built
 * <button>s that don't use ui/Button (except the small remove "x" inside a
 * Badge chip), and every text / date / search
 * <input> is at least 44px tall. Checkboxes, switches and radios keep their
 * size (their labels and hit areas cover them). No effect at md and up.
 */
export const PHONE_TAP_TARGETS =
  "max-md:[&_button:not([role=checkbox]):not([role=switch]):not([role=radio]):not([data-slot=badge]_*)]:min-h-11 max-md:[&_button:not([role=checkbox]):not([role=switch]):not([role=radio]):not([data-slot=badge]_*)]:min-w-11 max-md:[&_input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range])]:min-h-11";
