"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Bookmark,
  FileUp,
  Grid2X2,
  List,
  Moon,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";

import AuthControls from "@/components/auth-controls";
import { createClient } from "@/lib/supabase/client";
import { listUserBooks } from "@/lib/books/supabase";

type Book = {
  id: string;
  title: string;
  author: string;
  format: "EPUB" | "PDF";
  progress: number;

  // Public manifest book
  file?: string | null;

  // User uploaded book
  file_path?: string | null;

  cover?: string;
  category?: string;

  source?: "public" | "user";
};


function fileSizeLabel(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type ManifestBook = {
  id: string;
  title: string;
  author?: string;
  format: "EPUB" | "PDF";
  category?: string;
  file: string;
  cover?: string;
};

/* -------------------------------------------------------------------------- */
/* Load public books from /public/books/manifest.json                         */
/* -------------------------------------------------------------------------- */

async function loadManifestBooks(): Promise<ManifestBook[]> {
  const response = await fetch("/books/manifest.json", {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Could not load books manifest (${response.status} ${response.statusText})`,
    );
  }

  const data = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("books/manifest.json must contain an array of books.");
  }

  return data;
}

/* -------------------------------------------------------------------------- */
/* Book cover                                                                 */
/* -------------------------------------------------------------------------- */

function Cover({ book, compact = false }: { book: Book; compact?: boolean }) {
  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden rounded-sm bg-secondary p-4 text-foreground shadow-[5px_7px_0_rgba(38,42,44,0.08)] ${
        compact ? "h-40 w-28" : "h-64 w-44"
      }`}
    >
      <div className="flex items-center justify-between text-[8px] font-semibold uppercase tracking-[0.2em]">
        <span>{book.format}</span>

        <span>{book.source === "public" ? "public" : "folio"}</span>
      </div>

      {book.cover ? (
        <div className="absolute inset-0">
          <img src={book.cover} alt="" className="h-full w-full object-cover" />

          <div className="absolute inset-0 bg-black/10" />
        </div>
      ) : (
        <div className="whitespace-pre-line text-[17px] font-semibold leading-[1.08] tracking-[-0.04em]">
          {book.title.toUpperCase()}
        </div>
      )}

      <div className="relative border-t border-current/20 pt-2 text-[8px] uppercase tracking-[0.16em]">
        {book.author || "Unknown author"}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Library                                                                     */
/* -------------------------------------------------------------------------- */

export function LibraryShell() {
  const [books, setBooks] = useState<Book[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});

  const [query, setQuery] = useState("");

  const [view, setView] = useState<"grid" | "list">(() =>
    typeof window === "undefined"
      ? "grid"
      : (localStorage.getItem("folio-view") as "grid" | "list") || "grid",
  );

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadName, setUploadName] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadState, setUploadState] = useState<"idle" | "preparing" | "uploading" | "processing" | "saving" | "complete" | "failed">("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadBytes, setUploadBytes] = useState(0);
  const [dark, setDark] = useState(false);

  /* ------------------------------------------------------------------------ */
  /* Theme                                                                    */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    const stored = localStorage.getItem("folio-theme");

    const next =
      stored === "dark" ||
      (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);

    setDark(next);

    document.documentElement.classList.toggle("dark", next);
  }, []);

  function toggleTheme() {
    const next = !dark;

    setDark(next);

    localStorage.setItem("folio-theme", next ? "dark" : "light");

    document.documentElement.classList.toggle("dark", next);
  }

  /* ------------------------------------------------------------------------ */
  /* Load library                                                              */
  /* ------------------------------------------------------------------------ */

  useEffect(() => {
    let mounted = true;

    async function loadLibrary() {
      try {
        setLoading(true);
        setError("");

        const supabase = createClient();

        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError) console.error("Auth check failed:", authError);

        /* Load only books belonging to this signed-in user, including saved public catalogue records. */

        let userRecords: Book[] = [];
        let progressRows: {
          book_id: string;
          progress: number;
        }[] = [];

        if (auth.user) {
          const records = await listUserBooks();

          userRecords = records.map((book) => ({
            ...book,
            file: (book as { public_file?: string }).public_file ?? undefined,
            format: book.format.toUpperCase() as Book["format"],
            progress: 0,
            source: book.source ?? "user",
          }));

          /* -------------------------------------------------------------- */
          /* Reading progress                                               */
          /* -------------------------------------------------------------- */

          const ids = records.map((book) => book.id);

          if (ids.length > 0) {
            const { data: rows, error: progressError } = await supabase
              .from("reading_progress")
              .select("book_id, progress")
              .in("book_id", ids);

            if (progressError) {
              console.error("Failed to load reading progress:", progressError);
            } else {
              progressRows = rows ?? [];
            }
          }
        }

        /* ------------------------------------------------------------------ */
        /* 4. Update state                                                     */
        /* ------------------------------------------------------------------ */

        if (!mounted) return;

        setBooks(userRecords);

        setProgress(
          Object.fromEntries(
            progressRows.map((row) => [row.book_id, Number(row.progress)]),
          ),
        );

        setLoading(false);
      } catch (err) {
        console.error("Failed to load library:", err);

        if (!mounted) return;

        setError(
          err instanceof Error ? err.message : "Unable to load your library.",
        );

        setLoading(false);
      }
    }

    loadLibrary();

    return () => {
      mounted = false;
    };
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Upload                                                                    */
  /* ------------------------------------------------------------------------ */

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    const valid =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".epub");

    if (!valid) {
      setError("Please choose an EPUB or PDF file.");

      event.target.value = "";

      return;
    }

    setUploading(true);
    setUploadState("preparing");
    setUploadPercent(0);
    setUploadBytes(0);
    setError("");

    try {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Sign in to upload books.");
      const title = uploadName.trim() || file.name.replace(/\.(epub|pdf)$/i, "");
      const form = new FormData();
      form.append("file", file);
      form.append("title", title);
      setUploadState("uploading");

      const response = await new Promise<Response>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/books/upload");
        xhr.upload.onprogress = (progress) => {
          if (!progress.lengthComputable) return;
          setUploadBytes(progress.loaded);
          setUploadPercent(Math.round((progress.loaded / progress.total) * 100));
        };
        xhr.onerror = () => reject(new Error("Network error while uploading. Check your connection and try again."));
        xhr.onload = () => resolve(new Response(xhr.responseText, { status: xhr.status, headers: { "content-type": xhr.getResponseHeader("content-type") ?? "" } }));
        xhr.send(form);
      });

      setUploadState("processing");
      const contentType = response.headers.get("content-type") ?? "";
      const body = await response.text();
      let result: { book?: Book; error?: string } = {};
      if (body && contentType.includes("application/json")) {
        try { result = JSON.parse(body) as typeof result; } catch { throw new Error("The server returned an invalid upload response."); }
      }
      if (!response.ok) {
        throw new Error(result.error || (response.status === 413 ? "This file is too large." : response.status >= 500 ? "The server could not process this upload." : "Upload failed. Please try again."));
      }
      if (!result.book) throw new Error("The upload completed without a saved book record.");
      setUploadState("saving");
      const record = result.book;

      const newBook: Book = {
        ...record,

        format: record.format.toUpperCase() as Book["format"],

        progress: 0,

        source: "user",
      };

      setBooks((current) => [newBook, ...current]);
      setUploadState("complete");
      setUploadPercent(100);
      setUploadBytes(file.size);
      setUploadName("");
      event.target.value = "";
      window.setTimeout(() => { setUploadOpen(false); setUploadState("idle"); }, 700);
    } catch (err) {
      setUploadState("failed");
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Search                                                                    */
  /* ------------------------------------------------------------------------ */

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return books;
    }

    return books.filter((book) =>
      `${book.title} ${book.author} ${book.category ?? ""}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [books, query]);

  /* ------------------------------------------------------------------------ */
  /* Currently reading                                                        */
  /* ------------------------------------------------------------------------ */

  const current = filtered.find(
    (book) => (progress[book.id] ?? 0) > 0 && (progress[book.id] ?? 0) < 1,
  );

  /* ------------------------------------------------------------------------ */
  /* Render                                                                    */
  /* ------------------------------------------------------------------------ */

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* ================================================================== */}
        {/* Sidebar                                                             */}
        {/* ================================================================== */}

        <aside className="hidden w-60 shrink-0 flex-col border-r border-border px-6 py-8 lg:flex">
          <Link
            href="/library"
            className="mb-14 flex items-center gap-2 text-lg font-semibold"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="size-4" />
            </span>
            folio
          </Link>

          <nav className="flex flex-col gap-2 text-sm">
            <span className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Workspace
            </span>

            <Link
              href="/library"
              className="flex items-center gap-3 rounded-lg bg-secondary px-3 py-2.5"
            >
              <BookOpen className="size-4" />
              Library
            </Link>

            <Link
              href="/explore"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-muted-foreground hover:bg-secondary"
            >
              <Search className="size-4" />
              Explore
            </Link>

            <Link
              href="/collections"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-muted-foreground hover:bg-secondary"
            >
              <Bookmark className="size-4" />
              Collections
            </Link>

            <Link
              href="/highlights"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-muted-foreground hover:bg-secondary"
            >
              <Sparkles className="size-4" />
              Highlights
            </Link>

            <span className="mb-3 mt-10 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Personal
            </span>

            <Link
              href="/settings"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-muted-foreground hover:bg-secondary"
            >
              <Settings2 className="size-4" />
              Settings
            </Link>
          </nav>
        </aside>

        {/* ================================================================== */}
        {/* Main content                                                        */}
        {/* ================================================================== */}

        <section className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-12 lg:py-10">
          {/* Header ---------------------------------------------------------- */}

          <header className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {new Intl.DateTimeFormat(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                }).format(new Date())}
              </p>

              <h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                Your reading space
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"
              >
                {dark ? (
                  <Sun className="size-4" />
                ) : (
                  <Moon className="size-4" />
                )}
              </button>

              <AuthControls />
            </div>
          </header>

          {/* Error ----------------------------------------------------------- */}

          {error && (
            <p
              role="alert"
              className="mt-5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          {/* Continue reading ------------------------------------------------ */}

          <div className="mt-8 flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Keep going
              </p>

              <h2 className="mt-2 text-xl font-semibold">
                {current ? current.title : "Start a new chapter"}
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                {current
                  ? `${Math.round((progress[current.id] ?? 0) * 100)}% complete`
                  : "Upload a book to begin building your shelf."}
              </p>
            </div>

            {current ? (
              <Link
                href={`/read/${current.id}`}
                className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
              >
                Continue reading
              </Link>
            ) : (
              <button
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
              >
                <Upload className="size-4" />
                Add a book
              </button>
            )}
          </div>

          {/* Search + view -------------------------------------------------- */}

          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex max-w-xl flex-1 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2">
              <Search className="size-4 text-muted-foreground" />

              <span className="sr-only">Search your library</span>

              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search your library"
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>

            <div className="flex items-center gap-1 rounded-lg border border-border p-1">
              <button
                aria-label="Grid view"
                onClick={() => {
                  setView("grid");
                  localStorage.setItem("folio-view", "grid");
                }}
                className={`rounded-md p-2 ${
                  view === "grid" ? "bg-secondary" : "text-muted-foreground"
                }`}
              >
                <Grid2X2 className="size-4" />
              </button>

              <button
                aria-label="List view"
                onClick={() => {
                  setView("list");
                  localStorage.setItem("folio-view", "list");
                }}
                className={`rounded-md p-2 ${
                  view === "list" ? "bg-secondary" : "text-muted-foreground"
                }`}
              >
                <List className="size-4" />
              </button>
            </div>
          </div>

          {/* Books ----------------------------------------------------------- */}

          <div className="mt-8">
            {loading ? (
              <p className="py-10 text-sm text-muted-foreground">
                Loading your books…
              </p>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-12 text-center">
                <FileUp className="mx-auto size-6 text-muted-foreground" />

                <p className="mt-4 font-medium">Your shelf is waiting.</p>

                <p className="mt-2 text-sm text-muted-foreground">
                  Add an EPUB or PDF to make this space yours.
                </p>

                <button
                  onClick={() => setUploadOpen(true)}
                  className="mt-5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"
                >
                  Upload a book
                </button>
              </div>
            ) : view === "grid" ? (
              /* ============================================================ */
              /* GRID                                                         */
              /* ============================================================ */

              <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((book) => {
                  const percent = Math.round((progress[book.id] ?? 0) * 100);

                  return (
                    <Link
                      key={`${book.source ?? "book"}-${book.id}`}
                      href={`/read/${book.id}`}
                      className="group"
                    >
                      <Cover book={book} />

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-medium group-hover:underline">
                            {book.title}
                          </h2>

                          <p className="mt-1 text-sm text-muted-foreground">
                            {book.author || "Unknown author"}
                          </p>

                          {book.category && (
                            <p className="mt-1 truncate text-xs text-muted-foreground/70">
                              {book.category}
                            </p>
                          )}
                        </div>

                        <span className="shrink-0 text-xs text-muted-foreground">
                          {percent}%
                        </span>
                      </div>

                      <div className="mt-3 h-1 rounded-full bg-secondary">
                        <div
                          className="h-1 rounded-full bg-primary"
                          style={{
                            width: `${percent}%`,
                          }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              /* ============================================================ */
              /* LIST                                                         */
              /* ============================================================ */

              <div className="divide-y divide-border rounded-2xl border border-border bg-card">
                {filtered.map((book) => {
                  const percent = Math.round((progress[book.id] ?? 0) * 100);

                  return (
                    <Link
                      key={`${book.source ?? "book"}-${book.id}`}
                      href={`/read/${book.id}`}
                      className="flex items-center gap-4 p-4 hover:bg-secondary"
                    >
                      <Cover book={book} compact />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate font-medium">{book.title}</h2>

                          {book.source === "public" && (
                            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                              Public
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-sm text-muted-foreground">
                          {book.author || "Unknown author"} · {book.format}
                        </p>

                        <div className="mt-4 h-1 max-w-md rounded-full bg-secondary">
                          <div
                            className="h-1 rounded-full bg-primary"
                            style={{
                              width: `${percent}%`,
                            }}
                          />
                        </div>
                      </div>

                      <span className="text-sm text-muted-foreground">
                        {percent}%
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ==================================================================== */}
      {/* Upload modal                                                          */}
      {/* ==================================================================== */}

      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-30 grid place-items-center bg-foreground/30 p-5 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Add to your shelf
                </p>

                <h2 className="mt-2 text-xl font-semibold">Upload a book</h2>
              </div>

              <button
                onClick={() => setUploadOpen(false)}
                aria-label="Close upload"
                className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-6 grid gap-4">
              <input
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                placeholder="Title (optional)"
                className="h-11 rounded-lg border border-border bg-background px-3 outline-none"
              />

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background px-4 py-8 text-sm text-muted-foreground hover:bg-secondary">
                <Upload className="size-4" />

                {uploading ? `${uploadState === "preparing" ? "Preparing…" : uploadState === "processing" ? "Processing…" : uploadState === "saving" ? "Saving…" : uploadState === "complete" ? "Complete" : "Uploading…"} ${uploadPercent}%` : "Choose EPUB or PDF"}

                <input
                  type="file"
                  accept="application/pdf,.epub"
                  onChange={handleUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>

              {uploading && <div className="grid gap-2" aria-live="polite"><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{fileSizeLabel(uploadBytes)} uploaded</span><span>{uploadState}</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${uploadPercent}%` }} /></div></div>}

              <p className="text-xs leading-5 text-muted-foreground">
                Files are stored privately in Supabase Storage and remain
                visible only to your account.
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default LibraryShell;
