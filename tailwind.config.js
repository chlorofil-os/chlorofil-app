import chlorofilPreset, { chlorofilContent } from "@chlorofil-os/react/tailwind-preset";

/**
 * The `chlorofil` preset from `@chlorofil-os/react` holds everything themable (tokens, font
 * stack); this config adds the app's files and the package's (`chlorofilContent`), whose classes
 * the shell uses.
 *
 * @type {import('tailwindcss').Config}
 */
export default {
  presets: [chlorofilPreset],
  content: ["./index.html", "./src/**/*.{ts,tsx}", ...chlorofilContent],
};
