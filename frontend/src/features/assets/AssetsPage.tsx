import {
  Archive,
  ArchiveRestore,
  FileText,
  Image as ImageIcon,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  Badge,
  EmptyState,
  ErrorState,
  NoAccount,
  SegTabs,
  Skeleton,
} from "../../components/ui";
import { PageHeader } from "../../layout/PageHeader";
import {
  assetUrl,
  deleteAsset,
  generateAsset,
  getAssets,
  updateAsset,
  uploadAsset,
  type Asset,
} from "../../lib/api";
import { fmtDate } from "../../lib/format";
import { usePolitician } from "../../lib/PoliticianContext";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const VIEWS = [
  { key: "all", label: "All" },
  { key: "favorites", label: "Favorites" },
  { key: "archived", label: "Archive" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

export default function AssetsPage() {
  const { selected } = usePolitician();
  const toast = useToast();
  const [view, setView] = useState<ViewKey>("all");
  const [search, setSearch] = useState("");
  const [collection, setCollection] = useState("");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dep =
    selected?.id == null ? null : `${selected.id}:${view}:${search}:${collection}`;
  const { data, loading, error, reload } = useData(
    () =>
      getAssets(selected!.id, {
        search: search || undefined,
        collection: collection || undefined,
        favorites: view === "favorites",
        archived: view === "archived",
      }),
    dep,
  );

  const collections = useMemo(
    () => Array.from(new Set((data ?? []).map((a) => a.collection).filter(Boolean))) as string[],
    [data],
  );

  async function onUpload(files: FileList | null) {
    const file = files?.[0];
    if (!file || !selected) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.push("File too large (max 5 MB)", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await uploadAsset(selected.id, {
          title: file.name.replace(/\.[^.]+$/, ""),
          data_b64: String(reader.result),
          kind: file.type === "application/pdf" ? "pdf" : "image",
          collection: collection || undefined,
        });
        toast.push("Asset uploaded", "success");
        reload();
      } catch (e) {
        toast.push(String(e instanceof Error ? e.message : e), "error");
      }
    };
    reader.readAsDataURL(file);
  }

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || !selected) return;
    setGenerating(true);
    try {
      await generateAsset(selected.id, prompt.trim(), collection || undefined);
      toast.push("Image generated", "success");
      setPrompt("");
      reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setGenerating(false);
    }
  }

  const header = (
    <PageHeader
      title="Assets"
      subtitle="Your media library — uploads, brand files and AI-generated visuals."
      actions={
        selected ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
              className="hidden"
              aria-label="Upload file"
              onChange={(e) => onUpload(e.target.files)}
            />
            <button onClick={() => fileRef.current?.click()} className="btn-dark">
              <Upload size={15} /> Upload
            </button>
          </>
        ) : undefined
      }
    />
  );

  if (!selected)
    return (
      <>
        {header}
        <NoAccount />
      </>
    );

  return (
    <div className="space-y-5">
      {header}

      {/* AI generate bar */}
      <form onSubmit={onGenerate} className="card flex flex-wrap items-center gap-2.5 p-3">
        <Sparkles size={17} className="ml-1.5 shrink-0 text-pulse" aria-hidden />
        <label htmlFor="gen-prompt" className="sr-only">
          Describe an image to generate
        </label>
        <input
          id="gen-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe a visual to generate — e.g. “ward visit poster, monsoon theme”"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-mocha/70"
        />
        <button
          type="submit"
          disabled={generating || !prompt.trim()}
          className="btn-accent !py-2 disabled:opacity-40"
        >
          {generating ? "Generating…" : "Generate"}
        </button>
      </form>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <SegTabs tabs={VIEWS} value={view} onChange={setView} />
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mocha" />
          <label htmlFor="asset-search" className="sr-only">
            Search assets
          </label>
          <input
            id="asset-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            className="input w-full !pl-9"
          />
        </div>
        {collections.length > 0 && (
          <>
            <label htmlFor="asset-collection" className="sr-only">
              Filter by collection
            </label>
            <select
              id="asset-collection"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
              className="input"
            >
              <option value="">All collections</option>
              {collections.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </>
        )}
      </div>

      {loading && !data && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      )}
      {error && <ErrorState message={error} onRetry={reload} />}

      {data &&
        (data.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title={view === "archived" ? "Archive is empty" : "No assets found"}
            hint={
              search || collection
                ? "Try clearing the search or collection filter."
                : "Upload a file or generate a visual with AI above."
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {data.map((a) => (
              <AssetCard key={a.id} asset={a} politicianId={selected.id} onChanged={reload} />
            ))}
          </div>
        ))}
    </div>
  );
}

function AssetCard({
  asset: a,
  politicianId,
  onChanged,
}: {
  asset: Asset;
  politicianId: number;
  onChanged: () => void;
}) {
  const toast = useToast();
  const isImage = (a.mime ?? "").startsWith("image/");

  async function patch(body: Parameters<typeof updateAsset>[2], message: string) {
    try {
      await updateAsset(politicianId, a.id, body);
      toast.push(message, "success");
      onChanged();
    } catch (e) {
      toast.push(String(e instanceof Error ? e.message : e), "error");
    }
  }

  return (
    <figure className="card card-hover group overflow-hidden p-0">
      <div className="relative aspect-square bg-surface2">
        {isImage ? (
          <img
            src={assetUrl(a.url)}
            alt={a.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-mocha">
            <FileText size={40} aria-hidden />
          </div>
        )}
        {/* Hover actions */}
        <div className="absolute inset-x-0 top-0 flex justify-end gap-1 p-2 opacity-0 transition group-hover:opacity-100">
          <IconAction
            label={a.favorite ? "Remove from favorites" : "Add to favorites"}
            onClick={() => patch({ favorite: !a.favorite }, a.favorite ? "Unfavorited" : "Favorited")}
          >
            <Star size={14} className={a.favorite ? "fill-sun text-sun" : ""} />
          </IconAction>
          <IconAction
            label={a.archived ? "Restore from archive" : "Archive"}
            onClick={() => patch({ archived: !a.archived }, a.archived ? "Restored" : "Archived")}
          >
            {a.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
          </IconAction>
          <IconAction
            label="Delete asset"
            danger
            onClick={async () => {
              if (!window.confirm(`Delete “${a.title}” permanently?`)) return;
              try {
                await deleteAsset(politicianId, a.id);
                toast.push("Asset deleted", "success");
                onChanged();
              } catch (e) {
                toast.push(String(e instanceof Error ? e.message : e), "error");
              }
            }}
          >
            <Trash2 size={14} />
          </IconAction>
        </div>
        {a.favorite && (
          <Star
            size={14}
            className="absolute left-2 top-2 fill-sun text-sun group-hover:opacity-0"
            aria-label="Favorite"
          />
        )}
      </div>
      <figcaption className="p-3">
        <div className="truncate text-sm font-semibold text-ink" title={a.title}>
          {a.title}
        </div>
        <div className="t-caption mt-1 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            {a.kind === "ai_image" && <Badge tone="accent">AI</Badge>}
            {a.collection && <span className="truncate">{a.collection}</span>}
          </span>
          <span className="shrink-0">{fmtDate(a.created_at)}</span>
        </div>
      </figcaption>
    </figure>
  );
}

function IconAction({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-full bg-surface/90 shadow-soft backdrop-blur transition ${
        danger ? "text-coral hover:bg-coral hover:text-white" : "text-ink hover:bg-surface"
      }`}
    >
      {children}
    </button>
  );
}
