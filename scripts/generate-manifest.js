const fs = require("fs");
const path = require("path");

const BOOKS_DIR = path.join(process.cwd(), "public", "books");
const MANIFEST_PATH = path.join(BOOKS_DIR, "manifest.json");

const SUPPORTED_FORMATS = {
  ".pdf": "PDF",
  ".epub": "EPUB",
};

function walkDirectory(directory) {
  const results = [];

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      results.push(...walkDirectory(fullPath));
    } else {
      results.push(fullPath);
    }
  }

  return results;
}

function createId(title, relativePath) {
  const base = path
    .basename(relativePath, path.extname(relativePath))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return base || `book-${Date.now()}`;
}

function cleanTitle(filename) {
  return path
    .basename(filename, path.extname(filename))
    .replace(/\s+/g, " ")
    .trim();
}

if (!fs.existsSync(BOOKS_DIR)) {
  console.error(`❌ Books directory not found: ${BOOKS_DIR}`);
  process.exit(1);
}

const files = walkDirectory(BOOKS_DIR);

const books = files
  .filter((file) => {
    const extension = path.extname(file).toLowerCase();
    return SUPPORTED_FORMATS[extension];
  })
  .map((file) => {
    const relativePath = path.relative(BOOKS_DIR, file);
    const pathParts = relativePath.split(path.sep);

    const filename = pathParts.pop();
    const category = pathParts.join("/");

    const extension = path.extname(filename).toLowerCase();

    const webPath =
      "/books/" +
      relativePath
        .split(path.sep)
        .map(encodeURIComponent)
        .join("/");

    const title = cleanTitle(filename);

    return {
      id: createId(title, relativePath),
      title,
      author: "",
      format: SUPPORTED_FORMATS[extension],
      category: category || "Uncategorized",
      file: webPath,
    };
  })
  .sort((a, b) => a.title.localeCompare(b.title));

fs.writeFileSync(
  MANIFEST_PATH,
  JSON.stringify(books, null, 2) + "\n",
  "utf8"
);

console.log(`✅ Generated manifest with ${books.length} books.`);
console.log(`📚 ${MANIFEST_PATH}`);