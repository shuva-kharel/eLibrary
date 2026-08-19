export type BookFormat = "EPUB" | "PDF";
export type BookSource = {
  name: string;
  url: string;
  kind: "manifest" | "google-drive" | "onedrive" | "direct";
};

export function configuredBookSources(): BookSource[] {
  return [
    {
      name: "Public books",
      url: process.env.NEXT_PUBLIC_BOOKS_MANIFEST ?? "/books/manifest.json",
      kind: "manifest",
    },
    process.env.NEXT_PUBLIC_GOOGLE_DRIVE_BOOKS_URL
      ? {
          name: "Google Drive",
          url: process.env.NEXT_PUBLIC_GOOGLE_DRIVE_BOOKS_URL,
          kind: "google-drive",
        }
      : null,
    process.env.NEXT_PUBLIC_ONEDRIVE_BOOKS_URL
      ? {
          name: "OneDrive",
          url: process.env.NEXT_PUBLIC_ONEDRIVE_BOOKS_URL,
          kind: "onedrive",
        }
      : null,
  ].filter(Boolean) as BookSource[];
}

export type Book = {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  progress: number;
  cover?: string;
  file?: string;
  category?: string;
};

export const demoBooks: Book[] = [
  {
    id: "designing-data",
    title: "Designing Data-Intensive Applications",
    author: "Martin Kleppmann",
    format: "PDF",
    progress: 0.68,
    cover: "DATA\nINTENSIVE\nAPPLICATIONS",
  },
  {
    id: "creative-act",
    title: "The Creative Act",
    author: "Rick Rubin",
    format: "EPUB",
    progress: 0.34,
    cover: "THE\nCREATIVE\nACT",
  },
  {
    id: "design-everyday",
    title: "Design for Everyday Things",
    author: "Don Norman",
    format: "EPUB",
    progress: 0.12,
    cover: "THE DESIGN\nOF EVERYDAY\nTHINGS",
  },
];

export function readLocalProgress(bookId: string) {
  if (typeof window === "undefined") return 0;
  return Number(window.localStorage.getItem(`folio-progress:${bookId}`) ?? 0);
}

export function saveLocalProgress(bookId: string, progress: number) {
  window.localStorage.setItem(`folio-progress:${bookId}`, String(progress));
}

export async function loadManifestBooks(): Promise<Book[]> {
  const source = configuredBookSources().find(
    (source) => source.kind === "manifest",
  );

  if (!source) return [];

  try {
    const response = await fetch(source.url, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Failed to load book manifest: ${response.status} ${response.statusText}`,
      );
    }

    const data = await response.json();

    const books = Array.isArray(data)
      ? data
      : Array.isArray(data.books)
        ? data.books
        : [];

    return books.map((book: any) => ({
      id: book.id,
      title: book.title,
      author: book.author ?? "Unknown Author",
      format: book.format,
      progress: book.progress ?? 0,
      cover: book.cover,
      file: book.file,
      category: book.category ?? "Uncategorized",
    }));
  } catch (error) {
    console.error("Failed to load books manifest:", error);
    return [];
  }
}
