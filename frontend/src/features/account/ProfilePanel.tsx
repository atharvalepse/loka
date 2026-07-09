import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, ErrorState, Section, SkeletonCard } from "../../components/ui";
import {
  assetUrl,
  getProfile,
  updateProfile,
  uploadAvatar,
  type ProfileUpdate,
} from "../../lib/api";
import { useToast } from "../../lib/toast";
import { useData } from "../../lib/useData";

const SOCIAL_KEYS = ["x", "linkedin", "instagram", "youtube"] as const;

export function ProfilePanel() {
  const toast = useToast();
  const { data, loading, error, reload } = useData(() => getProfile(), "profile");
  const [form, setForm] = useState<ProfileUpdate>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data)
      setForm({
        full_name: data.full_name ?? "",
        username: data.username ?? "",
        bio: data.bio ?? "",
        company: data.company ?? "",
        website: data.website ?? "",
        phone: data.phone ?? "",
        socials: { ...data.socials },
      });
  }, [data]);

  if (loading && !data) return <SkeletonCard lines={8} />;
  if (error || !data) return <ErrorState message={error} onRetry={reload} />;

  const set = (key: keyof ProfileUpdate, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile(form);
      toast.push("Profile saved", "success");
      reload();
    } catch (err) {
      toast.push(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setBusy(false);
    }
  }

  function pickAvatar(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await uploadAvatar(String(reader.result));
        toast.push("Profile photo updated", "success");
        reload();
      } catch (err) {
        toast.push(String(err instanceof Error ? err.message : err), "error");
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Avatar + identity summary */}
      <Section title="Photo">
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <button
            onClick={() => fileRef.current?.click()}
            aria-label="Change profile photo"
            className="group relative h-24 w-24 overflow-hidden rounded-full bg-gradient-to-br from-pulse to-coral shadow-card"
          >
            {data.avatar_url ? (
              <img
                src={assetUrl(data.avatar_url)}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-white">
                {(data.full_name ?? data.email)[0]?.toUpperCase()}
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
              <Camera size={20} className="text-white" />
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Upload profile photo"
            onChange={(e) => pickAvatar(e.target.files)}
          />
          <div>
            <div className="font-semibold text-ink">{data.full_name ?? "—"}</div>
            <div className="t-caption">{data.email}</div>
            <div className="mt-2 flex justify-center gap-1.5">
              <Badge tone="accent">{data.role}</Badge>
              <Badge tone="inverse">{data.plan} plan</Badge>
            </div>
          </div>
        </div>
      </Section>

      {/* Editable details */}
      <Section title="Details" className="lg:col-span-2">
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <Field id="p-name" label="Full name">
            <input
              id="p-name"
              value={form.full_name ?? ""}
              onChange={(e) => set("full_name", e.target.value)}
              className="input w-full"
            />
          </Field>
          <Field id="p-username" label="Username">
            <input
              id="p-username"
              value={form.username ?? ""}
              onChange={(e) => set("username", e.target.value)}
              className="input w-full"
              pattern="[a-zA-Z0-9_.\-]*"
            />
          </Field>
          <Field id="p-company" label="Company / office">
            <input
              id="p-company"
              value={form.company ?? ""}
              onChange={(e) => set("company", e.target.value)}
              className="input w-full"
            />
          </Field>
          <Field id="p-phone" label="Phone">
            <input
              id="p-phone"
              type="tel"
              value={form.phone ?? ""}
              onChange={(e) => set("phone", e.target.value)}
              className="input w-full"
            />
          </Field>
          <Field id="p-website" label="Website" className="sm:col-span-2">
            <input
              id="p-website"
              type="url"
              value={form.website ?? ""}
              onChange={(e) => set("website", e.target.value)}
              className="input w-full"
              placeholder="https://…"
            />
          </Field>
          <Field id="p-bio" label="Bio" className="sm:col-span-2">
            <textarea
              id="p-bio"
              value={form.bio ?? ""}
              onChange={(e) => set("bio", e.target.value)}
              className="input h-24 w-full !rounded-xl"
              maxLength={1000}
            />
          </Field>

          <div className="sm:col-span-2">
            <div className="t-label mb-2">Social links</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {SOCIAL_KEYS.map((k) => (
                <div key={k} className="flex items-center gap-2">
                  <span className="t-caption w-20 shrink-0 capitalize">{k}</span>
                  <label htmlFor={`p-social-${k}`} className="sr-only">
                    {k} profile URL
                  </label>
                  <input
                    id={`p-social-${k}`}
                    type="url"
                    value={form.socials?.[k] ?? ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        socials: { ...f.socials, [k]: e.target.value },
                      }))
                    }
                    className="input min-w-0 flex-1 !py-2 text-sm"
                    placeholder={`https://${k === "x" ? "x.com" : `${k}.com`}/…`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2 flex justify-end border-t border-line pt-4">
            <button type="submit" disabled={busy} className="btn-dark disabled:opacity-40">
              {busy ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </Section>
    </div>
  );
}

function Field({
  id,
  label,
  className = "",
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="t-label mb-1.5 block">
        {label}
      </label>
      {children}
    </div>
  );
}
