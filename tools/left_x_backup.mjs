// Use the same backup validation as the web app. Never send the file to the phone.
import { readFileSync } from "node:fs";
import { baseline, parseFile } from "../website/app/backup.js";

try {
  const backup = parseFile(readFileSync(0, "utf8"));
  if (!backup.observations?.every(record => record.capturedAt)) process.exit(1);
  process.stdout.write(JSON.stringify(baseline(backup).readings));
} catch {
  process.exit(1);
}
