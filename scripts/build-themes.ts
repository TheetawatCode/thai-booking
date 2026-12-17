// pnpm themes:build — สร้าง src/themes/*.css จาก docs/design/tokens.json
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { THEME_IDS, renderBaseCss, renderThemeCss, type DesignTokens } from "../src/domain/theme";

const root = process.cwd();
const tokens = JSON.parse(
  readFileSync(join(root, "docs/design/tokens.json"), "utf8"),
) as DesignTokens;

writeFileSync(join(root, "src/themes/base.css"), renderBaseCss(tokens));
for (const id of THEME_IDS) {
  writeFileSync(join(root, "src/themes", `${id}.css`), renderThemeCss(tokens, id));
}
console.log(`themes: เขียน base.css และ ${THEME_IDS.map((id) => `${id}.css`).join(", ")}`);
