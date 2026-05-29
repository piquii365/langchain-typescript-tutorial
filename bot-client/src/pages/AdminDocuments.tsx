import React, { useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import type { User } from "../types/auth.types";
import {
  ingestKnowledgeDocuments,
  uploadKnowledgeDocuments,
  type DocumentIngestResponse,
  type DocumentUploadRecord,
} from "../api";
import { FileUp, RefreshCcw, ShieldCheck, UploadCloud } from "lucide-react";

type OutletContext = {
  user: User | null;
};

const AdminDocuments: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useOutletContext<OutletContext>();
  const isAdmin = user?.role === "admin";

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [sourceDir, setSourceDir] = useState("uploads");
  const [collectionName, setCollectionName] = useState("company-knowledge");
  const [department, setDepartment] = useState("administration");
  const [docType, setDocType] = useState("");
  const [batchSize, setBatchSize] = useState(100);
  const [uploading, setUploading] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [uploadResult, setUploadResult] = useState<DocumentUploadRecord[]>([]);
  const [ingestResult, setIngestResult] =
    useState<DocumentIngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedSummary = useMemo(() => {
    if (selectedFiles.length === 0) {
      return "No files selected yet.";
    }

    return `${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"} ready to upload.`;
  }, [selectedFiles]);

  if (!isAdmin) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F5F4F0] px-6 text-center text-[#1A1A1A]">
        <div className="max-w-lg rounded-[28px] border border-[#D8D5CC] bg-white px-8 py-10 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-[#9b5c42]">
            Admin only
          </p>
          <h1 className="mb-3 text-3xl font-semibold tracking-[-0.03em]">
            Document ingestion workspace
          </h1>
          <p className="mb-6 text-sm leading-6 text-[#666]">
            You do not have permission to manage knowledge documents.
          </p>
          <button
            onClick={() => navigate("/chat")}
            className="rounded-2xl bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#2b2b2b]"
          >
            Back to chat
          </button>
        </div>
      </div>
    );
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setUploadResult([]);
    setIngestResult(null);
    setSelectedFiles(Array.from(event.target.files ?? []));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || uploading) {
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const response = await uploadKnowledgeDocuments(selectedFiles);
      setUploadResult(response.uploads);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleIngest = async () => {
    if (ingesting) {
      return;
    }

    setIngesting(true);
    setError(null);

    try {
      const response = await ingestKnowledgeDocuments({
        sourceDir,
        collectionName,
        department: department.trim() || undefined,
        docType: docType.trim() || undefined,
        batchSize,
      });
      setIngestResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ingest failed.");
    } finally {
      setIngesting(false);
    }
  };

  const handleUploadAndIngest = async () => {
    if (selectedFiles.length === 0) {
      setError("Select one or more documents first.");
      return;
    }

    setUploading(true);
    setIngesting(true);
    setError(null);

    try {
      const uploadResponse = await uploadKnowledgeDocuments(selectedFiles);
      setUploadResult(uploadResponse.uploads);

      const ingestResponse = await ingestKnowledgeDocuments({
        sourceDir: "uploads",
        collectionName,
        department: department.trim() || undefined,
        docType: docType.trim() || undefined,
        batchSize,
      });
      setIngestResult(ingestResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Upload and ingest failed.",
      );
    } finally {
      setUploading(false);
      setIngesting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#F5F4F0] px-6 py-8 text-[#1A1A1A]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <section className="rounded-[30px] border border-[#D8D5CC] bg-white px-8 py-7 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1A1A1A] text-white">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#9b5c42]">
                Admin tools
              </p>
              <h1 className="text-3xl font-semibold tracking-[-0.03em]">
                Upload and ingest documents
              </h1>
            </div>
          </div>
          <p className="max-w-3xl text-sm leading-6 text-[#666]">
            Upload new knowledge files, then run ingestion to refresh the RAG
            index. Files are stored in the server&apos;s docs upload folder
            before they are chunked and embedded.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          <section className="rounded-[30px] border border-[#D8D5CC] bg-white p-6 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.02em]">
                  Document upload
                </h2>
                <p className="text-sm text-[#666]">
                  Add PDFs, DOCX, MD, or TXT files for ingestion.
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedFiles([]);
                  setUploadResult([]);
                  setIngestResult(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-2 text-sm font-medium text-[#1A1A1A] transition hover:bg-[#F1EDE4]"
              >
                <RefreshCcw size={14} />
                Reset
              </button>
            </div>

            <label className="mb-4 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#D8D5CC] bg-[#FBFAF7] px-6 py-10 text-center transition hover:border-[#9b5c42] hover:bg-[#F9F4EF]">
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.md,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1A1A1A] text-white">
                <UploadCloud size={22} />
              </div>
              <p className="text-base font-medium text-[#1A1A1A]">
                Click to choose files or drag them here
              </p>
              <p className="mt-1 text-sm text-[#666]">{selectedSummary}</p>
            </label>

            {selectedFiles.length > 0 && (
              <div className="mb-5 rounded-2xl border border-[#E5E1D7] bg-[#FCFBF8] p-4">
                <p className="mb-2 text-sm font-medium text-[#333]">
                  Selected files
                </p>
                <ul className="space-y-2 text-sm text-[#555]">
                  {selectedFiles.map((file) => (
                    <li
                      key={`${file.name}-${file.size}`}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2"
                    >
                      <span className="truncate">{file.name}</span>
                      <span className="shrink-0 text-xs text-[#888]">
                        {(file.size / 1024).toFixed(1)} KB
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleUpload}
                disabled={selectedFiles.length === 0 || uploading}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#2b2b2b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <FileUp size={16} />
                {uploading ? "Uploading..." : "Upload files"}
              </button>
              <button
                onClick={handleUploadAndIngest}
                disabled={selectedFiles.length === 0 || uploading || ingesting}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#D8D5CC] bg-white px-4 py-3 text-sm font-semibold text-[#1A1A1A] transition hover:bg-[#F1EDE4] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UploadCloud size={16} />
                {uploading || ingesting
                  ? "Uploading and ingesting..."
                  : "Upload and ingest"}
              </button>
            </div>
          </section>

          <section className="rounded-[30px] border border-[#D8D5CC] bg-white p-6 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
            <h2 className="mb-1 text-xl font-semibold tracking-[-0.02em]">
              Ingest settings
            </h2>
            <p className="mb-5 text-sm text-[#666]">
              Control where documents are read from and how they are stored.
            </p>

            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[#333]">
                  Source folder
                </span>
                <input
                  value={sourceDir}
                  onChange={(e) => setSourceDir(e.target.value)}
                  className="w-full rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-3 text-sm outline-none transition focus:border-[#9b5c42]"
                  placeholder="uploads"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[#333]">
                  Collection name
                </span>
                <input
                  value={collectionName}
                  onChange={(e) => setCollectionName(e.target.value)}
                  className="w-full rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-3 text-sm outline-none transition focus:border-[#9b5c42]"
                  placeholder="company-knowledge"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-[#333]">
                    Department
                  </span>
                  <input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-3 text-sm outline-none transition focus:border-[#9b5c42]"
                    placeholder="administration"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-[#333]">
                    Doc type
                  </span>
                  <input
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-3 text-sm outline-none transition focus:border-[#9b5c42]"
                    placeholder="policy"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[#333]">
                  Batch size
                </span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value) || 1)}
                  className="w-full rounded-2xl border border-[#D8D5CC] bg-[#FBFAF7] px-4 py-3 text-sm outline-none transition focus:border-[#9b5c42]"
                />
              </label>

              <button
                onClick={handleIngest}
                disabled={ingesting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2B3990] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#24307c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldCheck size={16} />
                {ingesting ? "Ingesting..." : "Ingest source folder"}
              </button>
            </div>
          </section>
        </div>

        {error && (
          <section className="rounded-3xl border border-[#e2b8ad] bg-[#fdf2ef] px-5 py-4 text-sm text-[#9d4a39]">
            {error}
          </section>
        )}

        {(uploadResult.length > 0 || ingestResult) && (
          <div className="grid gap-6 lg:grid-cols-2">
            {uploadResult.length > 0 && (
              <section className="rounded-3xl border border-[#D8D5CC] bg-white p-5 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
                <h3 className="mb-3 text-lg font-semibold">Upload result</h3>
                <ul className="space-y-2 text-sm text-[#555]">
                  {uploadResult.map((file) => (
                    <li
                      key={`${file.storedAs}-${file.filename}`}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#FBFAF7] px-3 py-2"
                    >
                      <span className="truncate">{file.filename}</span>
                      <span className="shrink-0 text-xs text-[#888]">
                        {(file.bytes / 1024).toFixed(1)} KB
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {ingestResult && (
              <section className="rounded-3xl border border-[#D8D5CC] bg-white p-5 shadow-[0_16px_50px_rgba(26,26,26,0.08)]">
                <h3 className="mb-3 text-lg font-semibold">Ingest result</h3>
                <div className="grid gap-3 text-sm text-[#555] sm:grid-cols-2">
                  <div className="rounded-xl bg-[#FBFAF7] p-3">
                    <div className="text-xs uppercase tracking-[0.12em] text-[#888]">
                      Documents
                    </div>
                    <div className="mt-1 text-base font-semibold text-[#1A1A1A]">
                      {ingestResult.totalDocs}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FBFAF7] p-3">
                    <div className="text-xs uppercase tracking-[0.12em] text-[#888]">
                      Chunks
                    </div>
                    <div className="mt-1 text-base font-semibold text-[#1A1A1A]">
                      {ingestResult.totalChunks}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FBFAF7] p-3">
                    <div className="text-xs uppercase tracking-[0.12em] text-[#888]">
                      Duplicates skipped
                    </div>
                    <div className="mt-1 text-base font-semibold text-[#1A1A1A]">
                      {ingestResult.skippedDuplicates}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FBFAF7] p-3">
                    <div className="text-xs uppercase tracking-[0.12em] text-[#888]">
                      Duration
                    </div>
                    <div className="mt-1 text-base font-semibold text-[#1A1A1A]">
                      {(ingestResult.durationMs / 1000).toFixed(1)}s
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-sm text-[#666]">
                  Collection: {ingestResult.collectionName} · Source:{" "}
                  {ingestResult.sourceDir}
                </p>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDocuments;
