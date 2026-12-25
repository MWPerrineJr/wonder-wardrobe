import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_THEME_CHOICE,
  parseThemeChoice,
  readThemeChoice,
  saveThemeChoice,
  type ThemeChoice,
} from "@/lib/theme";

const LABELS: Record<ThemeChoice, string> = { light: "Light", dark: "Dark", system: "System" };

export function ThemeMenu() {
  const [choice, setChoice] = useState<ThemeChoice>(DEFAULT_THEME_CHOICE);

  return (
    // Read on opening: the server can't know the choice, and another menu may have changed it.
    <DropdownMenu onOpenChange={(open) => open && setChoice(readThemeChoice())}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Theme"
          className="inline-flex items-center justify-center rounded p-2 text-on-surface-variant hover:text-primary transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
            contrast
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="bg-popover text-popover-foreground border-border shadow-lg"
      >
        <DropdownMenuRadioGroup
          value={choice}
          onValueChange={(value) => {
            const next = parseThemeChoice(value);
            setChoice(next);
            saveThemeChoice(next);
          }}
        >
          {Object.entries(LABELS).map(([value, label]) => (
            <DropdownMenuRadioItem key={value} value={value} className="cursor-pointer">
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
