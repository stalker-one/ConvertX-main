import { readFile } from "node:fs/promises";

import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";

export const generateTailwind = async () => {
  const sourceText = await readFile("./src/main.css", "utf-8");
  return postcss([tailwind]).process(sourceText, {
    from: "./src/main.css",
    to: "./public/generated.css",
  });
};
