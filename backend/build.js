import { cpSync, copyFileSync } from "node:fs";
cpSync("frontend", "public", { recursive: true });
copyFileSync("node_modules/lucide/dist/umd/lucide.min.js", "public/icons.js");
