// Theme shared with the mobile app (packages/ui/src/theme.ts). Tailwind v4
// loads this through the `@config` line in src/app/globals.css.
import { tailwindTheme } from "../../packages/ui/src/theme";

export default {
  theme: {
    extend: tailwindTheme,
  },
};
