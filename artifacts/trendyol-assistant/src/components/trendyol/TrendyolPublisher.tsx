import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Upload,
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Settings2,
  KeyRound,
  Save,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProductGroup } from "@/types/trendyol";

export interface CredentialsStatus {
  configured: boolean;
  supplierId: string | null;
}

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: (status: CredentialsStatus) => void;
}

function SettingsDialog({ open, onOpenChange, onSaved }: SettingsDialogProps) {
  const [form, setForm] = useState({ supplierId: "", apiKey: "", apiSecret: "", integrationRef: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!form.supplierId || !form.apiKey || !form.apiSecret || !form.integrationRef) {
      setError("جميع الحقول مطلوبة");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/trendyol/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ error: "خطأ" }));
        setError((j as { error?: string }).error ?? "فشل الحفظ");
        return;
      }
      const j = await res.json() as { supplierId: string };
      onSaved({ configured: true, supplierId: j.supplierId });
      onOpenChange(false);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#FF6000]" />
            إعدادات Trendyol API
          </DialogTitle>
          <DialogDescription>
            أدخل بيانات الاعتماد مرة واحدة؛ تُحفظ بأمان على الخادم ولن تُعرض مجدداً.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="space-y-1.5">
            <Label htmlFor="supplierId">Supplier ID</Label>
            <Input id="supplierId" placeholder="مثال: 1234567" value={form.supplierId}
              onChange={e => setForm(p => ({ ...p, supplierId: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="integrationRef">Integration Reference</Label>
            <Input id="integrationRef" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={form.integrationRef}
              onChange={e => setForm(p => ({ ...p, integrationRef: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiKey">API Key</Label>
            <Input id="apiKey" placeholder="API Key" value={form.apiKey}
              onChange={e => setForm(p => ({ ...p, apiKey: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apiSecret">API Secret</Label>
            <Input id="apiSecret" type="password" placeholder="API Secret" value={form.apiSecret}
              onChange={e => setForm(p => ({ ...p, apiSecret: e.target.value }))} />
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

          <Button onClick={handleSave} disabled={saving} className="w-full gap-2 bg-[#FF6000] hover:bg-[#e55500] text-white">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            حفظ البيانات
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface PublishStatusRowProps {
  group: ProductGroup;
}

function PublishStatusRow({ group }: PublishStatusRowProps) {
  const [expanded, setExpanded] = useState(false);
  const title = group.data?.title ?? group.name ?? "منتج";
  const ps = group.publishStatus;
  const pr = group.publishResult;

  return (
    <div className={`flex flex-col rounded-xl border px-4 py-3 gap-1.5 text-sm transition-colors ${
      ps === "success" ? "bg-green-50 border-green-200"
      : ps === "error" ? "bg-red-50 border-red-200"
      : "bg-muted/40 border-muted"
    }`}>
      <div className="flex items-center gap-3">
        {ps === "uploading" && <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />}
        {ps === "success" && <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />}
        {ps === "error" && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
        {!ps && <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />}

        <span className="font-medium flex-1 truncate">{title}</span>

        {ps === "uploading" && <span className="text-xs text-muted-foreground">جاري الرفع والمعالجة...</span>}

        {ps === "success" && (
          <div className="flex items-center gap-2 shrink-0">
            {pr?.batchStatusUrl && (
              <a
                href={pr.batchStatusUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-green-700 hover:text-green-900 flex items-center gap-1 underline underline-offset-2"
              >
                تتبّع الدُفعة
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {pr?.productSearchUrl && (
              <a
                href={pr.productSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-700 hover:text-blue-900 flex items-center gap-1 underline underline-offset-2"
              >
                البحث بالباركود
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {ps === "error" && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="text-red-500 hover:text-red-700 flex items-center gap-1 text-xs shrink-0"
          >
            تفاصيل {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {ps === "error" && expanded && (
        <div className="text-xs text-red-600 bg-red-100/50 rounded-lg px-3 py-2 font-mono break-all">
          {pr?.error ?? "خطأ غير معروف"}
          {!!pr?.details && (
            <pre className="mt-1 whitespace-pre-wrap opacity-70">{JSON.stringify(pr.details, null, 2).slice(0, 400)}</pre>
          )}
        </div>
      )}

      {ps === "success" && (
        <div className="space-y-1">
          <p className="text-xs text-green-700">
            {pr?.imagesUploaded !== undefined ? `رُفعت ${pr.imagesUploaded} صورة · ` : ""}
            تم إرسال الطلب إلى Trendyol للمعالجة (قد تستغرق دقائق لتظهر في لوحة التحكم)
            {pr?.batchRequestId && (
              <span className="mr-1 font-mono opacity-70"> #{pr.batchRequestId.slice(0, 12)}...</span>
            )}
          </p>
          {pr?.warning && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
              ⚠ {pr.warning}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface TrendyolPublisherProps {
  groups: ProductGroup[];
  onStartPublish: () => void;
  publishing: boolean;
  credentialsStatus: CredentialsStatus | null;
  onCredentialsUpdated: (status: CredentialsStatus) => void;
}

export function TrendyolPublisher({
  groups,
  onStartPublish,
  publishing,
  credentialsStatus,
  onCredentialsUpdated,
}: TrendyolPublisherProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const completedGroups = groups.filter(g => g.status === "done" && g.data);
  const publishingGroups = groups.filter(g => g.publishStatus);
  const successCount = groups.filter(g => g.publishStatus === "success").length;
  const errorCount = groups.filter(g => g.publishStatus === "error").length;

  return (
    <section className="space-y-4">
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSaved={onCredentialsUpdated}
      />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-[#FF6000] text-white font-bold font-display text-sm">
            <Upload className="w-4 h-4" />
          </span>
          <h3 className="text-xl font-bold">الرفع المباشر على Trendyol</h3>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSettingsOpen(true)}
            className="gap-1.5 rounded-full h-9"
          >
            <Settings2 className="w-4 h-4" />
            إعدادات API
          </Button>

          <Button
            onClick={onStartPublish}
            disabled={publishing || completedGroups.length === 0 || !credentialsStatus?.configured}
            className="gap-2 rounded-full px-6 h-10 bg-[#FF6000] hover:bg-[#e55500] text-white shadow-lg shadow-orange-200 hover:-translate-y-0.5 transition-all"
          >
            {publishing ? (
              <><Loader2 className="w-4 h-4 animate-spin" />جاري الرفع...</>
            ) : (
              <><Upload className="w-4 h-4" />رفع {completedGroups.length} منتج على Trendyol</>
            )}
          </Button>
        </div>
      </div>

      {/* Credentials status */}
      {credentialsStatus === null && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-muted/50 border text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>جاري التحقق من إعدادات الاتصال...</span>
        </div>
      )}

      {credentialsStatus && !credentialsStatus.configured && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <KeyRound className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold mb-1">بيانات الاتصال غير مُعدَّة</p>
            <p className="text-xs text-amber-700">
              انقر على "إعدادات API" لإدخال بيانات Trendyol Seller API مرة واحدة.
            </p>
          </div>
        </div>
      )}

      {credentialsStatus?.configured && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            بيانات Trendyol مُعدَّة · Supplier ID:{" "}
            <span className="font-mono">{credentialsStatus.supplierId}</span>
          </span>
        </div>
      )}

      {/* Per-product results */}
      {publishingGroups.length > 0 && (
        <div className="space-y-2">
          {(successCount + errorCount) > 0 && (
            <div className="flex items-center gap-4 text-sm font-medium">
              {successCount > 0 && <span className="text-green-700">✓ نجح {successCount} منتج</span>}
              {errorCount > 0 && <span className="text-red-600">✗ فشل {errorCount} منتج</span>}
            </div>
          )}
          <div className="space-y-2">
            {groups.filter(g => g.publishStatus).map(group => (
              <PublishStatusRow key={group.id} group={group} />
            ))}
          </div>
        </div>
      )}

      {credentialsStatus?.configured && completedGroups.length > 0 && !publishing && publishingGroups.length === 0 && (
        <p className="text-xs text-muted-foreground">
          سيُرفع كل منتج محلل مع صوره. الصور تُخزَّن على الخادم وترسل إلى Trendyol كروابط عامة.
        </p>
      )}
    </section>
  );
}
