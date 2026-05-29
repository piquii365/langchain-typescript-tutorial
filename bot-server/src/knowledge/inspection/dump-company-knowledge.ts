import { fileURLToPath } from "node:url";
import { COLLECTIONS } from "../retrieval/chroma-store.ts";
import { searchCompanyKnowledge } from "../rag-tool.ts";

async function main() {
  const [query = "", limitArg = "5"] = process.argv.slice(2);
  const limit = Number.parseInt(limitArg, 10);
  const topK = Number.isFinite(limit) && limit > 0 ? limit : 5;

  console.log(`Collection: ${COLLECTIONS.COMPANY_DOCS}`);
  if (query.trim().length > 0) {
    console.log(`Query: ${query}`);
  }
  console.log(`Top K: ${topK}`);
  console.log("---");
  const output = await searchCompanyKnowledge(query || "company profile", {
    collection: "COMPANY_DOCS",
    topK,
  });
  console.log(output);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
